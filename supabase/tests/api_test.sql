-- API v1 (spec §7): chaves, escopo, idempotência e gravação pela RPC.
-- Rodar: supabase test db. Tudo dentro de uma transação desfeita no fim.
begin;
select plan(18);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000b1', 'dona@exemplo.test'),
  ('00000000-0000-4000-8000-0000000000b2', 'membro@exemplo.test');
insert into public.organizations (id, kind, attestor_type, legal_name, display_name, cnpj, status)
values ('00000000-0000-4000-8000-0000000000bb', 'dealer', 'reseller',
        'Revenda API Ltda', 'Revenda API', '55444333000122', 'active');
insert into public.memberships (user_id, org_id, role) values
  ('00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-0000000000bb', 'owner'),
  ('00000000-0000-4000-8000-0000000000b2', '00000000-0000-4000-8000-0000000000bb', 'member');
insert into public.vehicles (vin, plate, make, model, model_year, color)
values ('9BWZZZ377VT0AP001', 'APX1A23', 'Marca', 'Modelo', 2020, 'Prata');

create function pg_temp.login(uid text, aal text) returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', uid, 'role', 'authenticated', 'aal', aal)::text, true);
  set local role authenticated;
$$;
create function pg_temp.h(raw text) returns text language sql as $$
  select encode(extensions.digest(raw, 'sha256'), 'hex');
$$;
create function pg_temp.ev(km integer) returns jsonb language sql as $$
  select jsonb_build_object('vin', '9BWZZZ377VT0AP001', 'service_type', 'oil_change',
    'service_date', current_date::text, 'odometer_km', km,
    -- Mentiras que a RPC precisa ignorar.
    'attestor_org_id', gen_random_uuid(), 'source_channel', 'app');
$$;

create temporary table k (name text primary key, id uuid, raw text);
grant all on k to anon, authenticated;

-- ── Criação de chaves ─────────────────────────────────────────────────
select pg_temp.login('00000000-0000-4000-8000-0000000000b2', 'aal2');
select throws_ok($$ select public.create_api_key('00000000-0000-4000-8000-0000000000bb',
  array['events:write'], null) $$, '42501', null, 'membro que nao e owner nao cria chave');
select pg_temp.login('00000000-0000-4000-8000-0000000000b1', 'aal1');
select throws_ok($$ select public.create_api_key('00000000-0000-4000-8000-0000000000bb',
  array['events:write'], null) $$, '42501', null, 'owner sem MFA nao cria chave');
select pg_temp.login('00000000-0000-4000-8000-0000000000b1', 'aal2');
insert into k select 'write', c.key_id, c.api_key from public.create_api_key(
  '00000000-0000-4000-8000-0000000000bb', array['events:write'], null) c;
insert into k select 'read', c.key_id, c.api_key from public.create_api_key(
  '00000000-0000-4000-8000-0000000000bb', array['reports:read'], null) c;
insert into k select 'revoked', c.key_id, c.api_key from public.create_api_key(
  '00000000-0000-4000-8000-0000000000bb', array['events:write'], null) c;
select matches((select raw from k where name = 'write'), '^lst_live_[A-Za-z0-9_-]{43}$',
  'chave no formato lst_live_ + 32 bytes base64url');
select is((select count(*)::int from public.api_keys), 3, 'owner le as chaves da organizacao');
select throws_ok($$ select key_hash from public.api_keys $$, '42501', null,
  'nem o owner le o hash');
select public.revoke_api_key((select id from k where name = 'revoked'));
reset role;

select is((select count(*)::int from audit.events where action like 'api_key.%'
  and org_id = '00000000-0000-4000-8000-0000000000bb'), 4, 'criacao e revogacao auditadas');

-- ── Anônimo (a API) ───────────────────────────────────────────────────
set local role anon;
select throws_ok($$ select id from public.api_keys $$, '42501', null, 'anon nao le api_keys');
select throws_ok($$ select key from public.idempotency_keys $$, '42501', null,
  'anon nao le idempotency_keys');
select is(jsonb_array_length(to_jsonb(array(select public.verify_api_key(pg_temp.h(
  (select raw from k where name = 'revoked')))))), 0, 'chave revogada nao verifica');

create temporary table r1 as select public.api_insert_event(
  pg_temp.h((select raw from k where name = 'write')), 'idem-key-0001',
  repeat('a', 64), pg_temp.ev(40000)) as res;
select is((select (res ->> 'status')::int from r1), 201, 'chave valida grava');
select is((select (res ->> 'status')::int from (select public.api_insert_event(
  pg_temp.h((select raw from k where name = 'write')), 'idem-key-0001',
  repeat('a', 64), pg_temp.ev(40000)) as res) x), 200, 'replay com o mesmo corpo devolve 200');
select is((select res ->> 'event_id' from (select public.api_insert_event(
  pg_temp.h((select raw from k where name = 'write')), 'idem-key-0001',
  repeat('a', 64), pg_temp.ev(40000)) as res) x), (select res ->> 'event_id' from r1),
  'replay devolve o mesmo evento');
select is((select (res ->> 'status')::int from (select public.api_insert_event(
  pg_temp.h((select raw from k where name = 'write')), 'idem-key-0001',
  repeat('b', 64), pg_temp.ev(41000)) as res) x), 409, 'mesma chave, corpo diferente: conflito');
select is((select (res ->> 'status')::int from (select public.api_insert_event(
  pg_temp.h((select raw from k where name = 'revoked')), 'idem-key-0002',
  repeat('c', 64), pg_temp.ev(42000)) as res) x), 401, 'chave revogada recusada');
select is((select (res ->> 'status')::int from (select public.api_insert_event(
  pg_temp.h((select raw from k where name = 'read')), 'idem-key-0003',
  repeat('c', 64), pg_temp.ev(42000)) as res) x), 403, 'chave sem escopo recusada');
select is((select (res ->> 'reason') from (select public.api_insert_event(
  pg_temp.h((select raw from k where name = 'write')), 'idem-key-0004',
  repeat('d', 64), pg_temp.ev(30000)) as res) x), 'km_regression', 'triggers do livro valem');
reset role;

select is((select row(source_channel, attestor_org_id, attestor_name, api_key_id)::text
  from public.vehicle_events where id = (select (res ->> 'event_id')::uuid from r1)),
  row('api', '00000000-0000-4000-8000-0000000000bb'::uuid, 'Revenda API',
      (select id from k where name = 'write'))::text,
  'evento com canal api e organizacao da chave');

update public.api_keys set expires_at = now() - interval '1 second'
where id = (select id from k where name = 'write');
set local role anon;
select is((select (res ->> 'status')::int from (select public.api_insert_event(
  pg_temp.h((select raw from k where name = 'write')), 'idem-key-0005',
  repeat('e', 64), pg_temp.ev(50000)) as res) x), 401, 'chave expirada recusada');
reset role;

select * from finish();
rollback;
