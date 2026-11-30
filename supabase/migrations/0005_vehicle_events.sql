-- O livro: vehicle_events (spec §4.2). Substitui service_records.
--
-- APPEND-ONLY: há policy de SELECT (pública) e de INSERT (membro com MFA, em
-- nome da própria organização). NÃO há policy de UPDATE nem de DELETE, de
-- propósito. Correção é um evento novo com corrects_event_id.

create table if not exists public.vehicle_events (
  id                        uuid primary key default gen_random_uuid(),
  vin                       text not null references public.vehicles (vin),
  event_type                text not null check (event_type in (
                              'initial_registration', 'service', 'stock_entry',
                              'stock_exit', 'ownership_transfer', 'inspection')),
  service_type              text check (service_type in (
                              'scheduled_maintenance', 'oil_change', 'brakes',
                              'tires', 'suspension', 'electrical', 'other')),
  service_date              date not null,
  -- Carimbo de entrada. Para quem grava pela API ele é sempre now(), imposto
  -- por trigger (0006): ninguém de fora escolhe quando o evento entrou.
  recorded_at               timestamptz not null default now(),
  odometer_km               integer not null check (odometer_km >= 0),
  odometer_measured_at      timestamptz,
  attestor_type             text not null check (attestor_type in (
                              'dealership', 'authorized_service', 'independent_workshop',
                              'inspection', 'registry', 'owner', 'reseller')),
  -- Nome exibido de quem atestou. No histórico importado não há organização,
  -- só o nome; nos eventos novos o trigger copia o display_name dela.
  attestor_name             text not null check (length(attestor_name) between 1 and 200),
  attestor_org_id           uuid references public.organizations (id),
  source_channel            text not null check (source_channel in (
                              'seed', 'app', 'api', 'xml_import', 'renave_export', 'admin')),
  description               text not null default '' check (length(description) <= 2000),
  service_items             text[] not null default '{}' check (service_items <@ array[
                              'oil_and_filter', 'air_filter', 'spark_plugs', 'timing_belt',
                              'brake_pads', 'brake_fluid', 'coolant', 'battery', 'clutch',
                              'shock_absorbers', 'tires', 'alignment']::text[]),
  next_service_km           integer check (next_service_km is null or next_service_km >= 0),
  fiscal_doc_kind           text not null default 'none' check (fiscal_doc_kind in ('nfe', 'nfse', 'none')),
  fiscal_doc_key            text,
  fiscal_doc_emitter_cnpj   text check (fiscal_doc_emitter_cnpj ~ '^[0-9]{14}$'),
  fiscal_doc_cnpj_mismatch  boolean not null default false,
  fiscal_doc_status         text not null default 'not_provided' check (fiscal_doc_status in (
                              'not_provided', 'structure_valid', 'confirmed', 'cancelled', 'not_found')),
  odometer_photo_path       text check (length(odometer_photo_path) <= 300),
  odometer_photo_hash       text check (odometer_photo_hash ~ '^[a-f0-9]{64}$'),
  odometer_ocr_km           integer check (odometer_ocr_km is null or odometer_ocr_km >= 0),
  odometer_ocr_match        text check (odometer_ocr_match in ('match', 'mismatch', 'unreadable')),
  odometer_ocr_provider     text check (length(odometer_ocr_provider) <= 60),
  odometer_ocr_confidence   numeric(4, 3) check (odometer_ocr_confidence between 0 and 1),
  odometer_ocr_latency_ms   integer check (odometer_ocr_latency_ms >= 0),
  evidence_hash             text check (evidence_hash ~ '^[a-f0-9]{64}$'),
  corrects_event_id         uuid references public.vehicle_events (id),
  correction_reason         text,
  created_by                uuid references auth.users (id),
  api_key_id                uuid,

  constraint vehicle_events_service_type_iff_service check (
    (event_type = 'service') = (service_type is not null)),
  constraint vehicle_events_fiscal_doc_shape check (
    (fiscal_doc_kind = 'none' and fiscal_doc_key is null
       and fiscal_doc_status = 'not_provided')
    or (fiscal_doc_kind = 'nfe' and fiscal_doc_key ~ '^[0-9]{44}$')
    or (fiscal_doc_kind = 'nfse' and fiscal_doc_key ~ '^[0-9]{50}$')),
  constraint vehicle_events_correction_reason check (
    (corrects_event_id is null and correction_reason is null)
    or (corrects_event_id is not null
        and length(correction_reason) between 10 and 500)),
  -- Evidência mínima por canal (spec §4.2). `api` aceita sem foto, com a
  -- confiança rebaixada pelo domínio.
  constraint vehicle_events_app_requires_photo check (
    source_channel <> 'app' or odometer_photo_hash is not null),
  constraint vehicle_events_import_requires_evidence check (
    source_channel not in ('xml_import', 'renave_export') or evidence_hash is not null),
  -- Só o histórico importado do seed existe sem organização.
  constraint vehicle_events_org_required check (
    source_channel = 'seed' or attestor_org_id is not null)
);

create index if not exists vehicle_events_vin_date_idx
  on public.vehicle_events (vin, service_date);
create index if not exists vehicle_events_org_recorded_idx
  on public.vehicle_events (attestor_org_id, recorded_at);
create index if not exists vehicle_events_created_by_idx
  on public.vehicle_events (created_by);

-- Nunca duplicar serviço; a correção pode reaproveitar a nota e a foto.
create unique index if not exists vehicle_events_org_fiscal_doc_uniq
  on public.vehicle_events (attestor_org_id, fiscal_doc_key)
  where corrects_event_id is null and fiscal_doc_key is not null;
create unique index if not exists vehicle_events_org_photo_uniq
  on public.vehicle_events (attestor_org_id, odometer_photo_hash)
  where corrects_event_id is null and odometer_photo_hash is not null;

alter table public.vehicle_events enable row level security;

drop policy if exists "leitura publica do livro" on public.vehicle_events;
create policy "leitura publica do livro"
  on public.vehicle_events for select to anon, authenticated
  using (true);

-- Pela sessão o canal é sempre `app`. O canal `api` e a coluna api_key_id
-- são preenchidos só pela API v1 (A19), que grava por RPC.
drop policy if exists "membro com mfa grava em nome da propria organizacao"
  on public.vehicle_events;
create policy "membro com mfa grava em nome da propria organizacao"
  on public.vehicle_events for insert to authenticated
  with check (
    attestor_org_id in (select public.current_org_ids())
    and public.has_mfa()
    and source_channel = 'app'
    and api_key_id is null
  );

-- Recalls entram aqui porque apontam para o evento que comprova o reparo.
create table if not exists public.recalls (
  id                    text primary key,
  vin                   text not null references public.vehicles (vin),
  code                  text not null,
  announced_at          date not null,
  system                text not null,
  description           text not null default '',
  status                text not null check (status in ('pending', 'resolved')),
  resolved_by_event_id  uuid references public.vehicle_events (id)
);

create index if not exists recalls_vin_idx on public.recalls (vin);
create index if not exists recalls_resolved_by_idx
  on public.recalls (resolved_by_event_id);

alter table public.recalls enable row level security;

drop policy if exists "leitura publica de recalls" on public.recalls;
create policy "leitura publica de recalls"
  on public.recalls for select to anon, authenticated
  using (true);
