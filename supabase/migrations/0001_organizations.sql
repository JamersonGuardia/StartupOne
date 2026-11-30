-- Datas e horas do banco no fuso de Brasília (convenção do projeto).
alter database postgres set timezone to 'America/Sao_Paulo';

-- Organizações e pessoas (spec §4.1).
--
-- Quem atesta um evento é sempre uma organização, nunca uma pessoa solta: a
-- organização vem da membership de auth.uid(), nunca do formulário.

create table if not exists public.organizations (
  id            uuid primary key default gen_random_uuid(),
  kind          text not null check (kind in ('workshop', 'dealer', 'inspector', 'platform')),
  -- Tipo de atestador que os eventos desta organização recebem. Definido por
  -- nós no cadastro (conferindo CNPJ e CNAE), nunca escolhido no registro:
  -- é ele que decide a confiança do evento (domain/trust.ts).
  attestor_type text check (attestor_type in (
                  'dealership', 'authorized_service', 'independent_workshop',
                  'inspection', 'reseller', 'registry')),
  legal_name    text not null check (length(legal_name) between 2 and 200),
  display_name  text not null check (length(display_name) between 2 and 120),
  cnpj          text unique check (cnpj ~ '^[0-9]{14}$'),
  city          text not null default '',
  state         text not null default '' check (state = '' or state ~ '^[A-Z]{2}$'),
  status        text not null default 'invited' check (status in ('invited', 'active', 'suspended')),
  created_at    timestamptz not null default now(),
  constraint organizations_cnpj_required check (kind = 'platform' or cnpj is not null),
  -- A plataforma não atesta eventos: sem tipo de atestador, o carimbo recusa.
  constraint organizations_attestor_required check (kind = 'platform' or attestor_type is not null)
);

create table if not exists public.memberships (
  user_id     uuid not null references auth.users (id) on delete cascade,
  org_id      uuid not null references public.organizations (id) on delete cascade,
  role        text not null check (role in ('owner', 'member', 'admin')),
  created_at  timestamptz not null default now(),
  primary key (user_id, org_id)
);

create index if not exists memberships_org_idx on public.memberships (org_id);

-- `admin` só existe na organização `platform`.
create or replace function public.enforce_admin_only_on_platform()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.role = 'admin' and not exists (
    select 1 from public.organizations o
    where o.id = new.org_id and o.kind = 'platform'
  ) then
    raise exception 'papel admin so existe na organizacao platform'
      using errcode = 'check_violation';
  end if;
  return new;
end $$;

drop trigger if exists memberships_admin_only_on_platform on public.memberships;
create trigger memberships_admin_only_on_platform
  before insert or update on public.memberships
  for each row execute function public.enforce_admin_only_on_platform();

-- Dado pessoal fica fora do livro, em tabela apagável (spec §8).
create table if not exists public.contacts (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations (id) on delete cascade,
  user_id     uuid references auth.users (id) on delete set null,
  full_name   text not null check (length(full_name) between 2 and 200),
  email       text check (email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  phone       text check (phone ~ '^[0-9]{10,13}$'),
  created_at  timestamptz not null default now()
);

create index if not exists contacts_org_idx on public.contacts (org_id);
create index if not exists contacts_user_idx on public.contacts (user_id);

create table if not exists public.invitations (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.organizations (id) on delete cascade,
  email        text not null check (email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  role         text not null check (role in ('owner', 'member')),
  -- Só o hash do token: quem lê o banco não consegue aceitar o convite.
  token_hash   text not null unique check (token_hash ~ '^[a-f0-9]{64}$'),
  invited_by   uuid references auth.users (id) on delete set null,
  expires_at   timestamptz not null,
  accepted_at  timestamptz,
  created_at   timestamptz not null default now()
);

create index if not exists invitations_org_idx on public.invitations (org_id);
create index if not exists invitations_invited_by_idx on public.invitations (invited_by);
