-- Leitura pública do anúncio e visualizações atribuídas (A13, spec §4.3).
--
-- O anúncio nunca é listável por quem não é da revenda: a página pública
-- chega a ele só pelo share_token (128 bits aleatórios, enumerar é inviável).
-- A visualização continua de insert anônimo, mas só pode ser atribuída a um
-- link que existe para aquele veículo.

-- ── Leitura do anúncio pelo link ──────────────────────────────────────
-- Devolve só o que a página pública mostra: nada de id interno, CNPJ nem
-- preço de venda. Preço pedido só enquanto o anúncio está ativo. Token
-- desconhecido, malformado ou de anúncio removido: resultado vazio.
create or replace function public.get_listing_by_token(p_token text)
returns table (
  vin           text,
  plate         text,
  status        text,
  asking_price  numeric,
  dealer_name   text,
  dealer_city   text,
  dealer_state  text
)
language sql
stable
security definer
set search_path = ''
as $$
  select l.vin,
         v.plate,
         l.status,
         case when l.status = 'active' then l.asking_price end,
         o.display_name,
         o.city,
         o.state
  from public.listings l
  join public.vehicles v on v.vin = l.vin
  join public.organizations o on o.id = l.org_id
  where p_token ~ '^[a-f0-9]{32}$'
    and l.share_token = p_token
    and l.status in ('active', 'sold');
$$;

revoke execute on function public.get_listing_by_token(text) from public;
grant execute on function public.get_listing_by_token(text) to anon, authenticated;

-- ── Visualização só com link verdadeiro ───────────────────────────────
-- Helper para a policy: o anônimo não lê listings, então a conferência
-- precisa de security definer. Responde só sim/não.
create or replace function public.share_token_matches_vin(p_token text, p_vin text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.listings l
    where l.share_token = p_token and l.vin = p_vin);
$$;

revoke execute on function public.share_token_matches_vin(text, text) from public;
grant execute on function public.share_token_matches_vin(text, text) to anon, authenticated;

drop policy if exists "qualquer um registra visualizacao" on public.report_views;
create policy "qualquer um registra visualizacao"
  on public.report_views for insert to anon, authenticated
  with check (
    (share_token is null and via = 'direct')
    or (share_token is not null and via <> 'direct'
        and public.share_token_matches_vin(share_token, vin)));

-- ── Defesa em profundidade: o anônimo não lê nem altera ───────────────
revoke select, update, delete, truncate on public.listings from anon;
revoke select, update, delete, truncate on public.report_views from anon;
revoke update, delete, truncate on public.report_views from authenticated;

-- Painel da revenda (C11) lista anúncios por status dentro da organização.
create index if not exists listings_org_status_idx
  on public.listings (org_id, status, created_at desc);
