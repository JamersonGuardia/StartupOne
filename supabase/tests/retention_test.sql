-- Retenção (spec §8): agrega e apaga o antigo, preserva o recente e só a
-- plataforma lê os agregados. Rodar: supabase test db. Transação desfeita.
begin;
select plan(14);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000b1', 'admin@exemplo.test'),
  ('00000000-0000-4000-8000-0000000000b2', 'oficina@exemplo.test');
insert into public.memberships (user_id, org_id, role)
select '00000000-0000-4000-8000-0000000000b1', id, 'admin'
from public.organizations where kind = 'platform';
insert into public.memberships (user_id, org_id, role)
select '00000000-0000-4000-8000-0000000000b2', id, 'owner'
from public.organizations where cnpj = '11222333000181';

delete from public.search_log;
delete from public.report_views;
delete from public.vehicle_interest;

insert into public.search_log (identifier, kind, found, created_at) values
  ('BRA0S17', 'plate', true,  '2024-03-10 12:00-03'),
  ('BRA0S17', 'plate', true,  '2024-03-20 12:00-03'),
  ('ZZZ9Z99', 'plate', false, '2024-03-21 12:00-03'),
  ('BRA0S17', 'plate', true,  now() - interval '1 month');
insert into public.report_views (vin, via, viewed_at) values
  ('9BWZZZ377VT004251', 'qr',     '2024-03-05 12:00-03'),
  ('9BWZZZ377VT004251', 'qr',     '2024-03-06 12:00-03'),
  ('9BWZZZ377VT004251', 'direct', now() - interval '2 days');
insert into public.vehicle_interest (plate, email, created_at) values
  ('BRA0S17', 'antigo@exemplo.test', now() - interval '13 months'),
  ('BRA0S17', 'novo@exemplo.test',   now() - interval '11 months');

select is(public.executar_retencao(),
  '{"search_log": 3, "report_views": 2, "vehicle_interest": 1}'::jsonb, 'apaga só o antigo');
select is((select count(*)::int from public.search_log), 1, 'consulta recente fica');
select is((select count(*)::int from public.report_views), 1, 'visualização recente fica');
select is((select email from public.vehicle_interest), 'novo@exemplo.test', 'interesse recente fica');
select is((select consultas from public.search_log_mensal
  where mes = '2024-03-01' and kind = 'plate' and found), 2::bigint, 'consultas somadas por mês');
select is((select visualizacoes from public.report_views_mensal
  where mes = '2024-03-01' and via = 'qr'), 2::bigint, 'visualizações somadas por mês e VIN');

-- Rodar de novo soma ao mês já agregado em vez de sobrescrever.
insert into public.search_log (identifier, kind, found, created_at)
values ('BRA0S17', 'plate', true, '2024-03-30 12:00-03');
select public.agregar_search_log();
select is((select consultas from public.search_log_mensal
  where mes = '2024-03-01' and kind = 'plate' and found), 3::bigint, 'segunda rodada acumula');

-- ── Quem executa e quem lê ────────────────────────────────────────────
set local role anon;
select throws_ok($$ select public.executar_retencao() $$, '42501', null, 'anônimo não executa');
select throws_ok($$ select * from public.search_log_mensal $$, '42501', null, 'anônimo não lê agregado');
reset role;

select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-0000000000b2","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select throws_ok($$ select public.agregar_report_views() $$, '42501', null, 'membro não executa');
select is((select count(*)::int from public.search_log_mensal), 0, 'membro não vê consultas agregadas');
select is((select count(*)::int from public.report_views_mensal), 0, 'membro não vê visualizações agregadas');
reset role;

select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select is((select count(*)::int from public.search_log_mensal), 2, 'admin da plataforma lê consultas agregadas');
select is((select count(*)::int from public.report_views_mensal), 1, 'admin da plataforma lê visualizações agregadas');
reset role;

select * from finish();
rollback;
