-- Volta o banco de DEMONSTRAÇÃO ao estado do seed (A17).
-- Não rodar direto: use `node scripts/reset-demo.mjs`, que confere o projeto
-- antes. O runner executa este arquivo numa única transação (psql -1).
--
-- Apaga só o que nasceu depois do seed: eventos atestados por organização
-- (os do seed têm attestor_org_id nulo), anúncios, visualizações, consultas,
-- interesse, pedidos de titular, auditoria e organizações de teste. As três
-- organizações do seed (plataforma, Oficina e Revenda Demonstração) ficam,
-- com seus membros.

create temporary table reset_contagem (tabela text, apagadas bigint) on commit drop;

do $$
declare
  n bigint;
  total bigint := 0;
begin
  -- Recall que aponta para evento que vai sumir volta a ficar sem resolução.
  update public.recalls r
     set resolved_by_event_id = null
    from public.vehicle_events e
   where e.id = r.resolved_by_event_id and e.attestor_org_id is not null;

  -- Correções primeiro: apaga as folhas da cadeia até não sobrar nenhuma.
  loop
    delete from public.vehicle_events e
     where e.attestor_org_id is not null
       and not exists (select 1 from public.vehicle_events c where c.corrects_event_id = e.id);
    get diagnostics n = row_count;
    exit when n = 0;
    total := total + n;
  end loop;
  insert into reset_contagem values ('vehicle_events', total);

  delete from public.listings;          get diagnostics n = row_count;
  insert into reset_contagem values ('listings', n);
  delete from public.report_views;      get diagnostics n = row_count;
  insert into reset_contagem values ('report_views', n);
  delete from public.search_log;        get diagnostics n = row_count;
  insert into reset_contagem values ('search_log', n);
  delete from public.vehicle_interest;  get diagnostics n = row_count;
  insert into reset_contagem values ('vehicle_interest', n);
  delete from public.titular_requests;  get diagnostics n = row_count;
  insert into reset_contagem values ('titular_requests', n);
  delete from audit.events;             get diagnostics n = row_count;
  insert into reset_contagem values ('audit.events', n);

  -- Organizações de teste; memberships, contatos e convites vão em cascata.
  delete from public.organizations o
   where not ((o.kind = 'platform' and o.legal_name = 'Lastro')
              or o.cnpj in ('11222333000181', '44555666000172'));
  get diagnostics n = row_count;
  insert into reset_contagem values ('organizations', n);

  -- Veículos criados depois do seed e que ficaram sem nada apontando.
  delete from public.vehicles v
   where not exists (select 1 from public.vehicle_events e where e.vin = v.vin)
     and not exists (select 1 from public.recalls r where r.vin = v.vin);
  get diagnostics n = row_count;
  insert into reset_contagem values ('vehicles', n);
end $$;

select tabela, apagadas from reset_contagem order by tabela;
