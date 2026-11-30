-- Veículos (spec §4.3): leitura pública, escrita só pelo dono do banco.

create table if not exists public.vehicles (
  vin         text primary key check (vin ~ '^[A-HJ-NPR-Z0-9]{17}$'),
  plate       text not null unique check (plate ~ '^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$'),
  make        text not null,
  model       text not null,
  model_year  integer not null check (model_year between 1980 and 2100),
  color       text not null,
  created_at  timestamptz not null default now()
);

alter table public.vehicles enable row level security;

drop policy if exists "leitura publica de veiculos" on public.vehicles;
create policy "leitura publica de veiculos"
  on public.vehicles for select to anon, authenticated
  using (true);
