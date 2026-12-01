-- Chaves da API v1 e idempotência (spec §4.3 e §7).
--
-- A chave bruta aparece uma única vez, no retorno de create_api_key; o banco
-- guarda só o sha256. A API roda com a chave publicável e sem sessão: tudo o
-- que ela faz passa por RPC security definer que confere a chave por conta
-- própria. Nenhuma policy deixa anon ler estas tabelas.

create table if not exists public.api_keys (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations (id),
  prefix        text not null check (prefix ~ '^lst_(live|test)_.{3}$'),
  key_hash      text not null unique check (key_hash ~ '^[a-f0-9]{64}$'),
  last4         text not null check (length(last4) = 4),
  scopes        text[] not null check (
                  cardinality(scopes) > 0
                  and scopes <@ array['events:write', 'reports:read']::text[]),
  expires_at    timestamptz,
  revoked_at    timestamptz,
  created_by    uuid references auth.users (id) on delete set null,
  created_at    timestamptz not null default now()
);

create index if not exists api_keys_org_idx on public.api_keys (org_id);
create index if not exists api_keys_created_by_idx on public.api_keys (created_by);

create table if not exists public.idempotency_keys (
  org_id           uuid not null references public.organizations (id),
  key              text not null check (key ~ '^[A-Za-z0-9_.:-]{8,128}$'),
  request_hash     text not null check (request_hash ~ '^[a-f0-9]{64}$'),
  response_status  integer,
  response_body    jsonb,
  created_at       timestamptz not null default now(),
  primary key (org_id, key)
);

create index if not exists idempotency_keys_created_idx
  on public.idempotency_keys (created_at);

alter table public.api_keys enable row level security;
alter table public.idempotency_keys enable row level security;

-- Só leitura, e só o owner da organização. Nada de hash para fora: a coluna
-- key_hash não é concedida.
revoke all on public.api_keys, public.idempotency_keys from public, anon, authenticated;
grant select (id, org_id, prefix, last4, scopes, expires_at, revoked_at, created_at)
  on public.api_keys to authenticated;

create or replace function public.owned_org_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.org_id
  from public.memberships m
  join public.organizations o on o.id = m.org_id
  where m.user_id = (select auth.uid())
    and m.role = 'owner'
    and o.status = 'active';
$$;

drop policy if exists "owner le as chaves da propria organizacao" on public.api_keys;
create policy "owner le as chaves da propria organizacao"
  on public.api_keys for select to authenticated
  using (org_id in (select public.owned_org_ids()));

-- ── Criação: owner com MFA; devolve a chave bruta uma única vez ─────────
create or replace function public.create_api_key(
  p_org_id uuid, p_scopes text[], p_expires_at timestamptz, p_mode text default 'live')
returns table (key_id uuid, api_key text)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  raw text;
  new_id uuid;
begin
  if not public.has_mfa() or p_org_id not in (select public.owned_org_ids()) then
    raise exception 'so o owner da organizacao, com MFA, cria chaves'
      using errcode = 'insufficient_privilege';
  end if;
  if p_mode not in ('live', 'test') then
    raise exception 'modo de chave invalido' using errcode = 'check_violation';
  end if;
  if p_expires_at is not null and p_expires_at <= now() then
    raise exception 'expiracao no passado' using errcode = 'check_violation';
  end if;

  raw := 'lst_' || p_mode || '_'
    || translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/=', '-_');

  insert into public.api_keys (org_id, prefix, key_hash, last4, scopes, expires_at, created_by)
  values (p_org_id, left(raw, 12), encode(extensions.digest(raw, 'sha256'), 'hex'),
          right(raw, 4), p_scopes, p_expires_at, (select auth.uid()))
  returning id into new_id;

  insert into audit.events (actor_user_id, org_id, action, target, metadata)
  values ((select auth.uid()), p_org_id, 'api_key.created', new_id::text,
          jsonb_build_object('scopes', p_scopes, 'mode', p_mode));

  return query select new_id, raw;
end $$;

-- ── Revogação: owner com MFA; idempotente ─────────────────────────────
create or replace function public.revoke_api_key(p_key_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  key_org uuid;
begin
  select k.org_id into key_org from public.api_keys k where k.id = p_key_id;
  if not public.has_mfa() or key_org is null
     or key_org not in (select public.owned_org_ids()) then
    raise exception 'so o owner da organizacao, com MFA, revoga chaves'
      using errcode = 'insufficient_privilege';
  end if;

  update public.api_keys set revoked_at = now()
  where id = p_key_id and revoked_at is null;

  insert into audit.events (actor_user_id, org_id, action, target)
  values ((select auth.uid()), key_org, 'api_key.revoked', p_key_id::text);
end $$;

-- ── Verificação: recebe o sha256 da chave, nunca a chave ──────────────
-- Devolve organização e escopos de uma chave válida, ou nenhuma linha.
create or replace function public.verify_api_key(p_key_hash text)
returns table (key_id uuid, org_id uuid, scopes text[])
language sql
stable
security definer
set search_path = ''
as $$
  select k.id, k.org_id, k.scopes
  from public.api_keys k
  join public.organizations o on o.id = k.org_id
  where k.key_hash = p_key_hash
    and k.revoked_at is null
    and (k.expires_at is null or k.expires_at > now())
    and o.status = 'active';
$$;

-- ── Expurgo de idempotência (24 h) ────────────────────────────────────
-- Agendar com pg_cron no projeto: select cron.schedule('purge-idempotency',
-- '17 * * * *', 'select public.purge_idempotency_keys()');
create or replace function public.purge_idempotency_keys()
returns integer
language sql
volatile
security definer
set search_path = ''
as $$
  with gone as (
    delete from public.idempotency_keys
    where created_at < now() - interval '24 hours'
    returning 1
  )
  select count(*)::int from gone;
$$;

revoke execute on function public.owned_org_ids() from public, anon;
revoke execute on function public.create_api_key(uuid, text[], timestamptz, text) from public, anon;
revoke execute on function public.revoke_api_key(uuid) from public, anon;
revoke execute on function public.verify_api_key(text) from public;
revoke execute on function public.purge_idempotency_keys() from public, anon, authenticated;
grant execute on function public.owned_org_ids() to authenticated;
grant execute on function public.create_api_key(uuid, text[], timestamptz, text) to authenticated;
grant execute on function public.revoke_api_key(uuid) to authenticated;
grant execute on function public.verify_api_key(text) to anon, authenticated;

-- O livro sabe de qual chave veio cada evento da API.
alter table public.vehicle_events
  drop constraint if exists vehicle_events_api_key_fk;
alter table public.vehicle_events
  add constraint vehicle_events_api_key_fk
  foreign key (api_key_id) references public.api_keys (id);
create index if not exists vehicle_events_api_key_idx
  on public.vehicle_events (api_key_id);
