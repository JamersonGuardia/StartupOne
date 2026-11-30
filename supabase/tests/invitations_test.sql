-- Convites, membros e auditoria (spec §4.1, §6 e §8) com os papéis reais.
-- Rodar: supabase test db. Tudo dentro de uma transação desfeita no fim.
begin;
select plan(34);

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-000000000011', 'dono@exemplo.test', now()),
  ('00000000-0000-4000-8000-000000000012', 'membro@exemplo.test', now()),
  ('00000000-0000-4000-8000-000000000013', 'novo@exemplo.test', now()),
  ('00000000-0000-4000-8000-000000000014', 'outro@exemplo.test', now()),
  ('00000000-0000-4000-8000-000000000015', 'sem-confirmar@exemplo.test', null);
insert into public.organizations (id, kind, attestor_type, legal_name, display_name, cnpj, status)
values ('00000000-0000-4000-8000-0000000000bb', 'workshop', 'independent_workshop',
        'Oficina Convite Ltda', 'Oficina Convite', '55444333000122', 'active');
insert into public.memberships (user_id, org_id, role) values
  ('00000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-0000000000bb', 'owner'),
  ('00000000-0000-4000-8000-000000000012', '00000000-0000-4000-8000-0000000000bb', 'member');

create temporary table tok (name text primary key, token text);
grant select, insert on tok to authenticated;

create function pg_temp.login(uid text, aal text, email text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid,
    'role', 'authenticated', 'aal', aal, 'email', email)::text, true);
  set local role authenticated;
$$;

create function pg_temp.audits(act text) returns int language sql as $$
  select count(*)::int from audit.events where action = act;
$$;

-- ── Anônimo ───────────────────────────────────────────────────────────
set local role anon;
select throws_ok($$ select public.create_invitation('00000000-0000-4000-8000-0000000000bb', 'a@b.co', 'member') $$,
  '42501', null, 'anonimo nao cria convite');
select throws_ok($$ select public.accept_invitation(repeat('a', 64)) $$, '42501', null,
  'anonimo nao aceita convite');
select throws_ok($$ select public.remove_member('00000000-0000-4000-8000-0000000000bb',
  '00000000-0000-4000-8000-000000000012') $$, '42501', null, 'anonimo nao remove membro');
select throws_ok($$ select public.record_login() $$, '42501', null, 'anonimo nao registra login');
reset role;

-- ── Criar convite ─────────────────────────────────────────────────────
select pg_temp.login('00000000-0000-4000-8000-000000000012', 'aal2', 'membro@exemplo.test');
select throws_ok($$ select public.create_invitation('00000000-0000-4000-8000-0000000000bb', 'x@exemplo.test', 'member') $$,
  '42501', null, 'membro comum nao convida');
reset role;
select pg_temp.login('00000000-0000-4000-8000-000000000011', 'aal1', 'dono@exemplo.test');
select throws_ok($$ select public.create_invitation('00000000-0000-4000-8000-0000000000bb', 'x@exemplo.test', 'member') $$,
  '42501', null, 'dono sem segundo fator nao convida');
reset role;
select pg_temp.login('00000000-0000-4000-8000-000000000011', 'aal2', 'dono@exemplo.test');
select throws_ok($$ select public.create_invitation('00000000-0000-4000-8000-0000000000bb', 'nao-e-email', 'member') $$,
  '22023', null, 'e-mail invalido e recusado');
select throws_ok($$ select public.create_invitation('00000000-0000-4000-8000-0000000000bb', 'x@exemplo.test', 'admin') $$,
  '22023', null, 'convite nao da papel admin');
insert into tok select 'novo', public.create_invitation('00000000-0000-4000-8000-0000000000bb', ' NOVO@exemplo.test ', 'member');
insert into tok select 'expira', public.create_invitation('00000000-0000-4000-8000-0000000000bb', 'novo@exemplo.test', 'owner');
insert into tok select 'revoga', public.create_invitation('00000000-0000-4000-8000-0000000000bb', 'outro@exemplo.test', 'member');
reset role;
select ok((select token ~ '^[a-f0-9]{64}$' from tok where name = 'novo'), 'token cru tem 64 hex');
select is((select count(*)::int from public.invitations i join tok t
           on i.token_hash = t.token), 0, 'banco nao guarda o token cru');
select is(pg_temp.audits('invitation.created'), 3, 'cada convite criado gera auditoria');
select is((select count(*)::int from audit.events where action like 'invitation.%'
           and metadata::text ilike '%@%'), 0, 'auditoria sem e-mail');

-- ── Aceitar convite ───────────────────────────────────────────────────
select pg_temp.login('00000000-0000-4000-8000-000000000014', 'aal1', 'outro@exemplo.test');
select throws_like($$ select public.accept_invitation((select token from tok where name = 'novo')) $$,
  '%convite invalido%', 'e-mail diferente nao aceita');
reset role;
select pg_temp.login('00000000-0000-4000-8000-000000000013', 'aal1', 'novo@exemplo.test');
select is(public.accept_invitation((select token from tok where name = 'novo')),
  '00000000-0000-4000-8000-0000000000bb'::uuid, 'e-mail certo aceita e recebe a organizacao');
select throws_like($$ select public.accept_invitation((select token from tok where name = 'novo')) $$,
  '%convite invalido%', 'convite nao e reutilizado');
reset role;
select is((select role from public.memberships where user_id = '00000000-0000-4000-8000-000000000013'),
  'member', 'aceite cria a membership com o papel do convite');
select is(pg_temp.audits('invitation.accepted'), 1, 'aceite gera auditoria');

update public.invitations set expires_at = now() - interval '1 second'
 where token_hash = encode(extensions.digest((select token from tok where name = 'expira'), 'sha256'), 'hex');
select pg_temp.login('00000000-0000-4000-8000-000000000013', 'aal1', 'novo@exemplo.test');
select throws_like($$ select public.accept_invitation((select token from tok where name = 'expira')) $$,
  '%convite invalido%', 'convite expirado nao e aceito');
reset role;

-- ── Revogar ───────────────────────────────────────────────────────────
select pg_temp.login('00000000-0000-4000-8000-000000000011', 'aal2', 'dono@exemplo.test');
select lives_ok($$ select public.revoke_invitation((select id from public.invitations where email = 'outro@exemplo.test')) $$,
  'dono revoga convite pendente');
reset role;
select pg_temp.login('00000000-0000-4000-8000-000000000014', 'aal1', 'outro@exemplo.test');
select throws_like($$ select public.accept_invitation((select token from tok where name = 'revoga')) $$,
  '%convite invalido%', 'convite revogado nao e aceito');
reset role;
select is(pg_temp.audits('invitation.revoked'), 1, 'revogacao gera auditoria');

-- ── Membros ───────────────────────────────────────────────────────────
select pg_temp.login('00000000-0000-4000-8000-000000000011', 'aal2', 'dono@exemplo.test');
select throws_like($$ select public.change_member_role('00000000-0000-4000-8000-0000000000bb',
  '00000000-0000-4000-8000-000000000011', 'member') $$, '%ao menos um dono%', 'ultimo dono nao e rebaixado');
select throws_like($$ select public.remove_member('00000000-0000-4000-8000-0000000000bb',
  '00000000-0000-4000-8000-000000000011') $$, '%ao menos um dono%', 'ultimo dono nao e removido');
select throws_like($$ select public.change_member_role('00000000-0000-4000-8000-0000000000bb',
  '00000000-0000-4000-8000-000000000012', 'admin') $$, '%sem permissao%', 'dono de oficina nao da papel admin');
select lives_ok($$ select public.change_member_role('00000000-0000-4000-8000-0000000000bb',
  '00000000-0000-4000-8000-000000000012', 'owner') $$, 'dono promove membro');
select lives_ok($$ select public.remove_member('00000000-0000-4000-8000-0000000000bb',
  '00000000-0000-4000-8000-000000000013') $$, 'dono remove membro');
select lives_ok($$ select public.record_login() $$, 'sessao registra login');
reset role;
select is(pg_temp.audits('member.role_changed') + pg_temp.audits('member.removed'), 2,
  'papel e remocao geram auditoria');
select is((select actor_user_id::text from audit.events where action = 'auth.login'),
  '00000000-0000-4000-8000-000000000011', 'login auditado com o ator da sessao');

-- ── Triggers: pedido do titular e correção ────────────────────────────
set local role anon;
insert into public.titular_requests (request_type, full_name, email)
values ('deletion', 'Pessoa Ficticia', 'titular@exemplo.test');
reset role;
select is((select metadata::text from audit.events where action = 'titular.requested'),
  '{"request_type": "deletion"}', 'pedido do titular auditado sem nome nem e-mail');

-- Correção em evento existente do livro (sem disparar as regras de app).
alter table public.vehicle_events disable trigger user;
alter table public.vehicle_events enable trigger vehicle_events_audit_correction;
insert into public.vehicle_events (vin, event_type, service_type, service_date, odometer_km,
  attestor_type, attestor_name, attestor_org_id, source_channel, corrects_event_id, correction_reason)
select vin, event_type, service_type, service_date, odometer_km, attestor_type, attestor_name,
  attestor_org_id, source_channel, id, 'teste de auditoria'
from public.vehicle_events where corrects_event_id is null limit 1;
alter table public.vehicle_events enable trigger user;
select is(pg_temp.audits('event.corrected'), 1, 'correcao gera auditoria');

-- ── Correções da revisão de segurança ─────────────────────────────────
select pg_temp.login('00000000-0000-4000-8000-000000000011', 'aal2', 'dono@exemplo.test');
insert into tok values ('sem-confirmar', public.create_invitation(
  '00000000-0000-4000-8000-0000000000bb', 'sem-confirmar@exemplo.test', 'member'));
reset role;
select pg_temp.login('00000000-0000-4000-8000-000000000015', 'aal2', 'sem-confirmar@exemplo.test');
select throws_like($$ select public.accept_invitation((select token from tok where name = 'sem-confirmar')) $$,
  '%convite invalido%', 'e-mail nao confirmado nao aceita convite');
reset role;

update public.organizations set status = 'suspended' where id = '00000000-0000-4000-8000-0000000000bb';
select pg_temp.login('00000000-0000-4000-8000-000000000011', 'aal2', 'dono@exemplo.test');
select ok(not public.can_manage_org('00000000-0000-4000-8000-0000000000bb'),
  'dono de organizacao suspensa nao administra');
reset role;
update public.organizations set status = 'active' where id = '00000000-0000-4000-8000-0000000000bb';

-- Dono da organização platform, sem ser admin, não promove ninguém a admin.
insert into public.memberships (user_id, org_id, role)
select '00000000-0000-4000-8000-000000000014', id, 'owner' from public.organizations where kind = 'platform';
insert into public.memberships (user_id, org_id, role)
select '00000000-0000-4000-8000-000000000013', id, 'member' from public.organizations where kind = 'platform';
select pg_temp.login('00000000-0000-4000-8000-000000000014', 'aal2', 'outro@exemplo.test');
select throws_ok($$ select public.change_member_role((select id from public.organizations where kind = 'platform'),
  '00000000-0000-4000-8000-000000000013', 'admin') $$, '42501', null,
  'dono da platform sem ser admin nao promove a admin');
reset role;

select * from finish();
rollback;
