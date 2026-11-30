-- Regras do livro (spec §4.2) com os papéis reais do Supabase.
-- Rodar: supabase test db. Tudo dentro de uma transação desfeita no fim.
begin;
select plan(17);

-- Dois usuários: um da oficina de demonstração, outro de uma oficina rival.
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000001', 'oficina@exemplo.test'),
  ('00000000-0000-4000-8000-000000000002', 'rival@exemplo.test');
insert into public.organizations (id, kind, attestor_type, legal_name, display_name, cnpj, status)
values ('00000000-0000-4000-8000-0000000000aa', 'workshop', 'independent_workshop',
        'Oficina Rival Ltda', 'Oficina Rival', '99888777000166', 'active');
insert into public.memberships (user_id, org_id, role)
select '00000000-0000-4000-8000-000000000001', id, 'owner'
from public.organizations where cnpj = '11222333000181';
insert into public.memberships (user_id, org_id, role) values
  ('00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-0000000000aa', 'owner');

create temporary table ctx as
select id as org_id from public.organizations where cnpj = '11222333000181';
grant select on ctx to anon, authenticated;

-- Evento válido de app; os campos que o carimbo sobrescreve vêm "mentindo".
create function pg_temp.app_event(km integer, photo text, recorded timestamptz default '2001-01-01')
returns void language sql as $$
  insert into public.vehicle_events (vin, event_type, service_type, service_date,
    recorded_at, odometer_km, attestor_type, attestor_name, attestor_org_id,
    source_channel, odometer_photo_hash)
  values ('9BWZZZ377VT004251', 'service', 'oil_change', current_date, recorded, km,
    'dealership', 'Nome inventado', (select org_id from ctx), 'app', repeat(photo, 64));
$$;

create function pg_temp.login(uid text, aal text) returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', uid, 'role', 'authenticated', 'aal', aal)::text, true);
  set local role authenticated;
$$;

-- ── Anônimo ───────────────────────────────────────────────────────────
set local role anon;
select throws_ok($$ select pg_temp.app_event(30000, 'a') $$, '42501', null,
  'anonimo nao grava no livro');
select is((select count(*)::int from public.vehicle_events), 20, 'anonimo le o livro');
select throws_ok($$ select cnpj from public.organizations $$, '42501', null,
  'anonimo nao le o CNPJ das organizacoes');
select is((select count(*)::int from public.search_log), 0, 'anonimo nao le as consultas');
reset role;

-- ── Membro sem segundo fator ──────────────────────────────────────────
select pg_temp.login('00000000-0000-4000-8000-000000000001', 'aal1');
select throws_ok($$ select pg_temp.app_event(30000, 'b') $$, '42501', null,
  'sessao aal1 nao grava');
reset role;

-- ── Membro com MFA ────────────────────────────────────────────────────
select pg_temp.login('00000000-0000-4000-8000-000000000001', 'aal2');
select lives_ok($$ select pg_temp.app_event(30000, 'c') $$, 'sessao aal2 grava pela propria oficina');
select ok((select recorded_at > now() - interval '1 minute' from public.vehicle_events
           where odometer_photo_hash = repeat('c', 64)), 'recorded_at e o do servidor');
select is((select attestor_type || '|' || attestor_name from public.vehicle_events
           where odometer_photo_hash = repeat('c', 64)),
          'independent_workshop|Oficina Demonstração', 'tipo e nome do atestador vem da organizacao');
select is((select created_by::text from public.vehicle_events where odometer_photo_hash = repeat('c', 64)),
          '00000000-0000-4000-8000-000000000001', 'created_by e quem esta logado');
select throws_ok($$ select pg_temp.app_event(25000, 'd') $$, '23514', null,
  'km que regride e recusado');
select throws_ok($$
  insert into public.vehicle_events (vin, event_type, service_type, service_date, odometer_km,
    attestor_type, attestor_name, attestor_org_id, source_channel, odometer_photo_hash,
    fiscal_doc_kind, fiscal_doc_key, fiscal_doc_status)
  values ('9BWZZZ377VT004251', 'service', 'brakes', current_date, 31000, 'dealership', 'x',
    (select org_id from ctx), 'app', repeat('e', 64), 'nfe', repeat('1', 44), 'confirmed') $$,
  '23514', null, 'cliente nao declara a nota como confirmada');
update public.vehicle_events set odometer_km = 1;
delete from public.vehicle_events;
reset role;
select is((select count(*)::int from public.vehicle_events where odometer_km = 1), 0,
  'update pela sessao nao altera nada');
select is((select count(*)::int from public.vehicle_events), 21,
  'delete pela sessao nao apaga nada');
reset role;

-- ── Correção ──────────────────────────────────────────────────────────
select pg_temp.login('00000000-0000-4000-8000-000000000001', 'aal2');
select lives_ok($$
  insert into public.vehicle_events (vin, event_type, service_type, service_date, odometer_km,
    attestor_type, attestor_name, attestor_org_id, source_channel, odometer_photo_hash,
    corrects_event_id, correction_reason)
  select vin, event_type, service_type, service_date, 30500, attestor_type, attestor_name,
    attestor_org_id, 'app', odometer_photo_hash, id, 'km digitado errado na hora'
  from public.vehicle_events where odometer_photo_hash = repeat('c', 64) $$,
  'oficina corrige o proprio evento');
select throws_ok($$
  insert into public.vehicle_events (vin, event_type, service_type, service_date, odometer_km,
    attestor_type, attestor_name, attestor_org_id, source_channel, odometer_photo_hash,
    corrects_event_id, correction_reason)
  select vin, event_type, service_type, service_date, 30600, attestor_type, attestor_name,
    attestor_org_id, 'app', odometer_photo_hash, id, 'segunda correcao do mesmo'
  from public.vehicle_events where odometer_photo_hash = repeat('c', 64)
    and corrects_event_id is null $$,
  '23505', null, 'o mesmo evento nao e corrigido duas vezes');
reset role;

-- ── Outra organização ─────────────────────────────────────────────────
select pg_temp.login('00000000-0000-4000-8000-000000000002', 'aal2');
select throws_ok($$ select pg_temp.app_event(40000, 'f') $$, '42501', null,
  'oficina rival nao grava em nome da outra');
select throws_ok($$
  insert into public.vehicle_events (vin, event_type, service_type, service_date, odometer_km,
    attestor_type, attestor_name, attestor_org_id, source_channel, odometer_photo_hash,
    corrects_event_id, correction_reason)
  select vin, event_type, service_type, service_date, 31000, attestor_type, attestor_name,
    '00000000-0000-4000-8000-0000000000aa', 'app', repeat('g', 64), id, 'tentando corrigir o alheio'
  from public.vehicle_events where odometer_photo_hash = repeat('c', 64)
    and corrects_event_id is null $$,
  '23514', null, 'oficina rival nao corrige evento alheio');
reset role;

select * from finish();
rollback;
