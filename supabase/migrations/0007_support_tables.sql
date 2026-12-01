-- Tabelas de apoio (spec §4.3). As de escrita anônima (consulta, interesse,
-- titular, visualização) aceitam insert e não deixam ler: só a organização
-- `platform` lê. Nenhuma guarda IP nem identificador de visitante.

-- ── Anúncios da revenda ───────────────────────────────────────────────
-- Não é o livro: a revenda atualiza o status do anúncio. Leitura pública
-- só por RPC pelo share_token (A13), nunca por listagem.
create table if not exists public.listings (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations (id),
  vin           text not null references public.vehicles (vin),
  status        text not null default 'active' check (status in ('active', 'sold', 'removed')),
  share_token   text not null unique default encode(extensions.gen_random_bytes(16), 'hex'),
  asking_price  numeric(12, 2) check (asking_price > 0),
  sold_price    numeric(12, 2) check (sold_price > 0),
  sold_at       timestamptz,
  created_at    timestamptz not null default now(),
  constraint listings_sold_fields check (
    (status = 'sold') = (sold_at is not null))
);

create index if not exists listings_org_idx on public.listings (org_id);
create index if not exists listings_vin_idx on public.listings (vin);

alter table public.listings enable row level security;

drop policy if exists "membro le os anuncios da propria revenda" on public.listings;
create policy "membro le os anuncios da propria revenda"
  on public.listings for select to authenticated
  using (org_id in (select public.current_org_ids()) or public.is_platform_admin());

drop policy if exists "membro com mfa anuncia pela propria revenda" on public.listings;
create policy "membro com mfa anuncia pela propria revenda"
  on public.listings for insert to authenticated
  with check (org_id in (select public.current_org_ids()) and public.has_mfa());

drop policy if exists "membro com mfa atualiza o anuncio da propria revenda" on public.listings;
create policy "membro com mfa atualiza o anuncio da propria revenda"
  on public.listings for update to authenticated
  using (org_id in (select public.current_org_ids()) and public.has_mfa())
  with check (org_id in (select public.current_org_ids()) and public.has_mfa());

-- O anúncio muda de status; o veículo, a revenda e o link não.
revoke update on public.listings from anon, authenticated;
grant update (status, asking_price, sold_price, sold_at)
  on public.listings to authenticated;

-- ── Visualizações de relatório ────────────────────────────────────────
create table if not exists public.report_views (
  id           bigint generated always as identity primary key,
  vin          text not null references public.vehicles (vin),
  share_token  text check (share_token ~ '^[a-f0-9]{32}$'),
  via          text not null check (via in ('direct', 'share_link', 'qr')),
  viewed_at    timestamptz not null default now()
);

create index if not exists report_views_vin_idx on public.report_views (vin, viewed_at);

-- ── Consultas e interesse (como hoje) ─────────────────────────────────
create table if not exists public.search_log (
  id          bigint generated always as identity primary key,
  identifier  text not null check (identifier ~ '^[A-Z0-9]{1,17}$'),
  kind        text not null check (kind in ('plate', 'vin', 'invalid')),
  found       boolean not null,
  created_at  timestamptz not null default now()
);

create index if not exists search_log_created_idx on public.search_log (created_at desc);
create index if not exists search_log_identifier_idx on public.search_log (identifier, created_at);

create table if not exists public.vehicle_interest (
  id          uuid primary key default gen_random_uuid(),
  plate       text not null check (plate ~ '^[A-Z0-9]{7,17}$'),
  email       text not null check (email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  created_at  timestamptz not null default now(),
  unique (plate, email)
);

-- ── Pedidos do titular (LGPD, spec §8) ────────────────────────────────
create table if not exists public.titular_requests (
  id            uuid primary key default gen_random_uuid(),
  request_type  text not null check (request_type in ('access', 'correction', 'deletion', 'other')),
  full_name     text not null check (length(full_name) between 2 and 200),
  email         text not null check (email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  details       text not null default '' check (length(details) <= 2000),
  status        text not null default 'open' check (status in ('open', 'answered')),
  created_at    timestamptz not null default now()
);

alter table public.report_views     enable row level security;
alter table public.search_log       enable row level security;
alter table public.vehicle_interest enable row level security;
alter table public.titular_requests enable row level security;

drop policy if exists "qualquer um registra visualizacao" on public.report_views;
create policy "qualquer um registra visualizacao"
  on public.report_views for insert to anon, authenticated with check (true);
drop policy if exists "qualquer um registra consulta" on public.search_log;
create policy "qualquer um registra consulta"
  on public.search_log for insert to anon, authenticated with check (true);
drop policy if exists "qualquer um registra interesse" on public.vehicle_interest;
create policy "qualquer um registra interesse"
  on public.vehicle_interest for insert to anon, authenticated with check (true);
drop policy if exists "qualquer um registra pedido de titular" on public.titular_requests;
create policy "qualquer um registra pedido de titular"
  on public.titular_requests for insert to anon, authenticated
  with check (status = 'open');

drop policy if exists "plataforma le visualizacoes" on public.report_views;
create policy "plataforma le visualizacoes"
  on public.report_views for select to authenticated using (public.is_platform_admin());
drop policy if exists "plataforma le consultas" on public.search_log;
create policy "plataforma le consultas"
  on public.search_log for select to authenticated using (public.is_platform_admin());
drop policy if exists "plataforma le interesse" on public.vehicle_interest;
create policy "plataforma le interesse"
  on public.vehicle_interest for select to authenticated using (public.is_platform_admin());
drop policy if exists "plataforma le pedidos de titular" on public.titular_requests;
create policy "plataforma le pedidos de titular"
  on public.titular_requests for select to authenticated using (public.is_platform_admin());
