-- Métricas-norte (spec §11) para /admin/metricas. Só a organização
-- `platform` lê: as funções são security definer e recusam quem não é
-- administrador da plataforma. Datas e semanas no fuso de Brasília.

-- Evento efetivo = não foi corrigido por outro evento. O anti-join procura
-- por corrects_event_id, que até aqui não tinha índice.
create index if not exists vehicle_events_corrects_idx
  on public.vehicle_events (corrects_event_id)
  where corrects_event_id is not null;
create index if not exists listings_status_vin_idx
  on public.listings (status, vin);
create index if not exists report_views_share_token_idx
  on public.report_views (share_token)
  where share_token is not null;

create or replace function public.admin_metrics()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  resultado jsonb;
begin
  if not (public.is_platform_admin() and public.has_mfa()) then
    raise exception 'metricas restritas a plataforma' using errcode = '42501';
  end if;

  with efetivos as (
    select e.vin, e.service_date, e.recorded_at, e.source_channel
    from public.vehicle_events e
    where not exists (
      select 1 from public.vehicle_events c where c.corrects_event_id = e.id)
  ),
  frota as (
    select distinct l.vin from public.listings l where l.status = 'active'
  ),
  por_veiculo as (
    select f.vin,
           count(e.vin) as leituras,
           -- Anualizado sobre o intervalo do histórico, com piso de um ano
           -- para um carro com uma leitura só não valer "365 por ano".
           count(e.vin) / (greatest(coalesce(max(e.service_date) - min(e.service_date), 0), 365) / 365.0)
             as leituras_ano
    from frota f
    left join efetivos e on e.vin = f.vin
    group by f.vin
  ),
  vendas as (
    select l.vin,
           extract(epoch from l.sold_at - l.created_at) / 86400.0 as dias,
           l.sold_price / l.asking_price as razao_preco,
           (select count(*) from efetivos e
             where e.vin = l.vin and e.recorded_at <= l.sold_at) >= 2 as com_historico
    from public.listings l
    where l.status = 'sold'
  )
  select jsonb_build_object(
    'active_listings', (select count(*) from frota),
    'readings_per_vehicle_year', (select round(avg(leituras_ano), 2) from por_veiculo),
    'fleet_share_two_plus', (select round(avg((leituras >= 2)::int), 4) from por_veiculo),
    'non_app_share', (select round(avg((source_channel <> 'app')::int), 4)
                        from efetivos where source_channel <> 'seed'),
    'views_per_listing', (
      select round(count(v.id)::numeric / nullif((select count(*) from frota), 0), 2)
      from public.report_views v
      where v.vin in (select vin from frota)),
    -- O app ainda não grava o início do fluxo (C9).
    'median_registration_seconds', null,
    'sales', (
      select jsonb_object_agg(grupo, dados) from (
        select case when com_historico then 'with_history' else 'without_history' end as grupo,
               jsonb_build_object(
                 'count', count(*),
                 'avg_days', round(avg(dias), 1),
                 'avg_price_ratio', round(avg(razao_preco), 4)) as dados
        from vendas group by com_historico
      ) g)
  ) into resultado;

  return resultado;
end $$;

create or replace function public.admin_weekly_events_by_org(p_weeks integer default 8)
returns table (org_id uuid, org_name text, week_start date, events integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  semanas integer := least(greatest(coalesce(p_weeks, 8), 1), 52);
  inicio date := (date_trunc('week', now() at time zone 'America/Sao_Paulo'))::date
                 - (semanas - 1) * 7;
begin
  if not (public.is_platform_admin() and public.has_mfa()) then
    raise exception 'metricas restritas a plataforma' using errcode = '42501';
  end if;

  return query
  select o.id, o.display_name, s.semana::date,
         (select count(*)::integer from public.vehicle_events e
           where e.attestor_org_id = o.id
             and e.recorded_at >= (s.semana::timestamp at time zone 'America/Sao_Paulo')
             and e.recorded_at < ((s.semana + interval '7 days')::timestamp
                                  at time zone 'America/Sao_Paulo'))
  from public.organizations o
  cross join generate_series(inicio, inicio + (semanas - 1) * 7, interval '7 days') s(semana)
  where o.kind <> 'platform' and o.status = 'active'
  order by o.display_name, s.semana;
end $$;

revoke execute on function public.admin_metrics() from public, anon;
revoke execute on function public.admin_weekly_events_by_org(integer) from public, anon;
grant execute on function public.admin_metrics() to authenticated;
grant execute on function public.admin_weekly_events_by_org(integer) to authenticated;
