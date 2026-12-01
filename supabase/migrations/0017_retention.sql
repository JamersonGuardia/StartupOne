-- Retenção (spec §8, A21).
--
-- search_log e report_views: depois de 13 meses viram contagem mensal e a
-- linha bruta some. vehicle_interest: apagado após 12 meses. Tudo roda numa
-- rotina diária do pg_cron às 03:30 de Brasília (06:30 UTC).
-- idempotency_keys (24 h) entra quando a tabela existir.

-- ── Agregados (sem dado pessoal: só mês, tipo e contagem) ─────────────
create table if not exists public.search_log_mensal (
  mes       date    not null,
  kind      text    not null check (kind in ('plate', 'vin', 'invalid')),
  found     boolean not null,
  consultas bigint  not null check (consultas >= 0),
  primary key (mes, kind, found)
);

create table if not exists public.report_views_mensal (
  mes            date   not null,
  vin            text   not null references public.vehicles (vin),
  via            text   not null check (via in ('direct', 'share_link', 'qr')),
  visualizacoes  bigint not null check (visualizacoes >= 0),
  primary key (mes, vin, via)
);

create index if not exists report_views_mensal_vin_idx on public.report_views_mensal (vin);

alter table public.search_log_mensal   enable row level security;
alter table public.report_views_mensal enable row level security;
revoke all on public.search_log_mensal, public.report_views_mensal from public, anon, authenticated;
grant select on public.search_log_mensal, public.report_views_mensal to authenticated;

drop policy if exists "plataforma le consultas mensais" on public.search_log_mensal;
create policy "plataforma le consultas mensais"
  on public.search_log_mensal for select to authenticated
  using ((select public.is_platform_admin()));
drop policy if exists "plataforma le visualizacoes mensais" on public.report_views_mensal;
create policy "plataforma le visualizacoes mensais"
  on public.report_views_mensal for select to authenticated
  using ((select public.is_platform_admin()));

-- ── Rotinas ───────────────────────────────────────────────────────────
-- Apagar e somar no mesmo comando: nenhuma linha sai sem entrar na conta.
create or replace function public.agregar_search_log(antes_de timestamptz default now() - interval '13 months')
returns bigint
language sql
security definer
set search_path = ''
as $$
  with apagadas as (
    delete from public.search_log where created_at < antes_de
    returning kind, found, created_at
  ), somadas as (
    insert into public.search_log_mensal (mes, kind, found, consultas)
    select date_trunc('month', created_at at time zone 'America/Sao_Paulo')::date, kind, found, count(*)
    from apagadas group by 1, 2, 3
    on conflict (mes, kind, found)
      do update set consultas = public.search_log_mensal.consultas + excluded.consultas
  )
  select count(*) from apagadas;
$$;

create or replace function public.agregar_report_views(antes_de timestamptz default now() - interval '13 months')
returns bigint
language sql
security definer
set search_path = ''
as $$
  with apagadas as (
    delete from public.report_views where viewed_at < antes_de
    returning vin, via, viewed_at
  ), somadas as (
    insert into public.report_views_mensal (mes, vin, via, visualizacoes)
    select date_trunc('month', viewed_at at time zone 'America/Sao_Paulo')::date, vin, via, count(*)
    from apagadas group by 1, 2, 3
    on conflict (mes, vin, via)
      do update set visualizacoes = public.report_views_mensal.visualizacoes + excluded.visualizacoes
  )
  select count(*) from apagadas;
$$;

create or replace function public.apagar_interesse_antigo(antes_de timestamptz default now() - interval '12 months')
returns bigint
language sql
security definer
set search_path = ''
as $$
  with apagadas as (
    delete from public.vehicle_interest where created_at < antes_de returning 1
  )
  select count(*) from apagadas;
$$;

create or replace function public.executar_retencao()
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'search_log', public.agregar_search_log(),
    'report_views', public.agregar_report_views(),
    'vehicle_interest', public.apagar_interesse_antigo());
$$;

revoke execute on function public.agregar_search_log(timestamptz),
  public.agregar_report_views(timestamptz), public.apagar_interesse_antigo(timestamptz),
  public.executar_retencao() from public, anon, authenticated;

create index if not exists vehicle_interest_created_idx on public.vehicle_interest (created_at);
create index if not exists report_views_viewed_idx on public.report_views (viewed_at);

-- ── Agendamento ───────────────────────────────────────────────────────
-- No Supabase o pg_cron já vem pré-carregado. Num Postgres sem ele (teste
-- local fora do Supabase), a migration segue sem agendar e avisa.
do $$
begin
  if current_setting('shared_preload_libraries', true) not like '%pg_cron%' then
    raise notice 'pg_cron indisponível: retenção não agendada';
    return;
  end if;
  create extension if not exists pg_cron with schema pg_catalog;
  grant usage on schema cron to postgres;
  perform cron.schedule('lastro-retencao', '30 6 * * *', 'select public.executar_retencao()');
end $$;
