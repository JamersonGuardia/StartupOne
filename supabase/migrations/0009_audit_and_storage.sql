-- Auditoria (spec §4.3 e §6) e Storage das fotos do odômetro (spec §4.3).

-- ── audit.events ──────────────────────────────────────────────────────
-- Fora do schema public: a API REST não o expõe. Sem dado pessoal em
-- metadata. Quem grava são triggers e RPCs (A12); só `platform` lê.
create schema if not exists audit;
revoke all on schema audit from public, anon;
grant usage on schema audit to authenticated;

create table if not exists audit.events (
  id             bigint generated always as identity primary key,
  occurred_at    timestamptz not null default now(),
  actor_user_id  uuid references auth.users (id) on delete set null,
  org_id         uuid references public.organizations (id),
  action         text not null check (action ~ '^[a-z_.]{3,60}$'),
  target         text not null default '',
  metadata       jsonb not null default '{}'
);

create index if not exists audit_events_occurred_idx on audit.events (occurred_at desc);
create index if not exists audit_events_org_idx on audit.events (org_id);
create index if not exists audit_events_actor_idx on audit.events (actor_user_id);

alter table audit.events enable row level security;
revoke all on audit.events from public, anon, authenticated;
grant select on audit.events to authenticated;

drop policy if exists "plataforma le a auditoria" on audit.events;
create policy "plataforma le a auditoria"
  on audit.events for select to authenticated
  using (public.is_platform_admin());

-- ── Storage: odometer-photos ──────────────────────────────────────────
-- Bucket PRIVADO: a foto pode mostrar interior, pessoas ou o local. O
-- relatório público mostra só o hash. Caminho: org_id/vin/<sha256>.<ext>.
-- Sem policy de update nem de delete.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('odometer-photos', 'odometer-photos', false, 5242880,
        array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "membro com mfa envia foto na pasta da organizacao" on storage.objects;
create policy "membro com mfa envia foto na pasta da organizacao"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'odometer-photos'
    and (storage.foldername(name))[1] in (select public.current_org_ids()::text)
    and public.has_mfa()
  );

drop policy if exists "membro le as fotos da organizacao" on storage.objects;
create policy "membro le as fotos da organizacao"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'odometer-photos'
    and (storage.foldername(name))[1] in (select public.current_org_ids()::text)
  );

-- ── Grants de escrita ─────────────────────────────────────────────────
-- O Supabase concede escrita a anon e authenticated em toda tabela nova; a
-- RLS já barra, e isto deixa a barreira em duas camadas. O livro nunca é
-- alterado nem apagado por ninguém da API.
revoke insert, update, delete, truncate on public.organizations, public.memberships,
  public.contacts, public.invitations, public.vehicles, public.recalls
  from anon, authenticated;
revoke update, delete, truncate on public.vehicle_events from anon, authenticated;
revoke insert on public.vehicle_events from anon;
