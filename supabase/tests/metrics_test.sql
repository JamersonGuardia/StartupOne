-- Métricas-norte (spec §11): só o admin da plataforma, com MFA, lê.
-- Rodar: supabase test db. Tudo dentro de uma transação desfeita no fim.
begin;
select plan(11);

-- Base limpa para os anúncios e visualizações; o livro tem o seed.
delete from public.report_views;
delete from public.listings;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000a1', 'admin@exemplo.test'),
  ('00000000-0000-4000-8000-0000000000a2', 'oficina@metricas.test');
insert into public.organizations (id, kind, attestor_type, legal_name, display_name, cnpj, status) values
  ('00000000-0000-4000-8000-0000000000b1', 'platform', null, 'Lastro Plataforma', 'Lastro', null, 'active'),
  ('00000000-0000-4000-8000-0000000000b2', 'workshop', 'independent_workshop',
   'Oficina Métrica Ltda', 'Oficina Métrica', '55444333000122', 'active');
insert into public.memberships (user_id, org_id, role) values
  ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000b1', 'admin'),
  ('00000000-0000-4000-8000-0000000000a2', '00000000-0000-4000-8000-0000000000b2', 'owner');

-- Três veículos fictícios: M1 com 3 leituras em 2 anos (uma corrigida),
-- M2 com uma leitura, M3 sem leitura (só vendido).
insert into public.vehicles (vin, plate, make, model, model_year, color) values
  ('MTRC0000000000001', 'MTR1A11', 'Marca', 'Modelo', 2020, 'Prata'),
  ('MTRC0000000000002', 'MTR2A22', 'Marca', 'Modelo', 2020, 'Prata'),
  ('MTRC0000000000003', 'MTR3A33', 'Marca', 'Modelo', 2020, 'Prata');
insert into public.vehicle_events (id, vin, event_type, service_type, service_date,
  odometer_km, attestor_type, attestor_name, source_channel) values
  ('00000000-0000-4000-8000-0000000000e1', 'MTRC0000000000001', 'service', 'oil_change', '2024-01-01', 10000, 'independent_workshop', 'X', 'seed'),
  ('00000000-0000-4000-8000-0000000000e2', 'MTRC0000000000001', 'service', 'oil_change', '2025-01-01', 20000, 'independent_workshop', 'X', 'seed'),
  ('00000000-0000-4000-8000-0000000000e3', 'MTRC0000000000002', 'service', 'oil_change', '2025-06-01', 5000, 'independent_workshop', 'X', 'seed');
insert into public.vehicle_events (vin, event_type, service_type, service_date, odometer_km,
  attestor_type, attestor_name, source_channel, corrects_event_id, correction_reason) values
  ('MTRC0000000000001', 'service', 'oil_change', '2026-01-01', 30000, 'independent_workshop', 'X',
   'seed', null, null),
  ('MTRC0000000000001', 'service', 'oil_change', '2025-01-01', 20500, 'independent_workshop', 'X',
   'seed', '00000000-0000-4000-8000-0000000000e2', 'quilometragem digitada errada');
-- Um evento pela API desta semana, para a série semanal.
insert into public.vehicle_events (vin, event_type, service_type, service_date, odometer_km,
  attestor_type, attestor_name, attestor_org_id, source_channel) values
  ('MTRC0000000000003', 'service', 'oil_change', current_date, 1000, 'independent_workshop', 'X',
   '00000000-0000-4000-8000-0000000000b2', 'api');

insert into public.listings (org_id, vin, status, asking_price, sold_price, sold_at, created_at) values
  ('00000000-0000-4000-8000-0000000000b2', 'MTRC0000000000001', 'active', 90000, null, null, now()),
  ('00000000-0000-4000-8000-0000000000b2', 'MTRC0000000000002', 'active', 50000, null, null, now()),
  ('00000000-0000-4000-8000-0000000000b2', 'MTRC0000000000001', 'sold', 100000, 95000, now(), now() - interval '10 days'),
  ('00000000-0000-4000-8000-0000000000b2', 'MTRC0000000000002', 'sold', 50000, 50000, now(), now() - interval '20 days');
insert into public.report_views (vin, via) values
  ('MTRC0000000000001', 'direct'), ('MTRC0000000000001', 'qr'),
  ('MTRC0000000000001', 'direct'), ('MTRC0000000000002', 'direct');

create function pg_temp.login(uid text, aal text) returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', uid, 'role', 'authenticated', 'aal', aal)::text, true);
  set local role authenticated;
$$;

-- ── Recusas ───────────────────────────────────────────────────────────
set local role anon;
select throws_ok($$ select public.admin_metrics() $$, '42501', null, 'anonimo nao le metricas');
reset role;
select pg_temp.login('00000000-0000-4000-8000-0000000000a2', 'aal2');
select throws_ok($$ select public.admin_metrics() $$, '42501', null, 'membro de oficina nao le metricas');
select throws_ok($$ select * from public.admin_weekly_events_by_org(8) $$, '42501', null,
  'membro de oficina nao le a serie semanal');
reset role;
select pg_temp.login('00000000-0000-4000-8000-0000000000a1', 'aal1');
select throws_ok($$ select public.admin_metrics() $$, '42501', null, 'admin sem MFA nao le metricas');
reset role;

-- ── Admin da plataforma com MFA ───────────────────────────────────────
select pg_temp.login('00000000-0000-4000-8000-0000000000a1', 'aal2');
create temporary table m as select public.admin_metrics() as j;
select is((select (j ->> 'readings_per_vehicle_year')::numeric from m), 1.25,
  'leituras por veiculo por ano: (3 em 2 anos + 1) / 2');
select is((select (j ->> 'fleet_share_two_plus')::numeric from m), 0.5, 'metade da frota com 2+ leituras');
select is((select (j ->> 'views_per_listing')::numeric from m), 2.00, '4 consultas para 2 carros');
select is((select j -> 'median_registration_seconds' from m), 'null'::jsonb, 'mediana aguarda C9');
select is((select j #> '{sales,with_history}' from m),
  '{"count": 1, "avg_days": 10.0, "avg_price_ratio": 0.9500}'::jsonb, 'venda com historico');
select is((select j #> '{sales,without_history}' from m),
  '{"count": 1, "avg_days": 20.0, "avg_price_ratio": 1.0000}'::jsonb, 'venda sem historico');
select is((select sum(events)::int from public.admin_weekly_events_by_org(8)
           where org_id = '00000000-0000-4000-8000-0000000000b2'), 1, 'serie semanal conta o evento da API');
reset role;

select * from finish();
rollback;
