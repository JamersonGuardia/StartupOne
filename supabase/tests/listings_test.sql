-- Anúncios e visualizações (A13, spec §4.3) com os papéis reais do Supabase.
-- Rodar: supabase test db. Tudo dentro de uma transação desfeita no fim.
begin;
select plan(13);

-- Três anúncios da revenda de demonstração: ativo, vendido e removido.
insert into public.listings (vin, org_id, status, share_token, asking_price, sold_price, sold_at)
select x.vin, o.id, x.status, x.token, 89900, x.sold, x.sold_at
from public.organizations o,
  (values
    ('9BWZZZ377VT004251', 'active',  repeat('a', 32), null::numeric, null::timestamptz),
    ('9BGRD08X04G117974', 'sold',    repeat('b', 32), 85000, now()),
    ('93YLSR7UHFJ123456', 'removed', repeat('c', 32), null, null)
  ) as x (vin, status, token, sold, sold_at)
where o.cnpj = '44555666000172';

set local role anon;

select throws_ok('select count(*) from public.listings', '42501', null,
  'anonimo nao lista anuncios');
select throws_ok('select count(*) from public.report_views', '42501', null,
  'anonimo nao le visualizacoes');

select results_eq(
  $$ select vin, status, asking_price, dealer_name, dealer_state
     from public.get_listing_by_token(repeat('a', 32)) $$,
  $$ values ('9BWZZZ377VT004251'::text, 'active'::text, 89900::numeric,
             'Revenda Demonstração'::text, 'SP'::text) $$,
  'link de anuncio ativo devolve o anuncio com preco');
select results_eq(
  $$ select status, asking_price from public.get_listing_by_token(repeat('b', 32)) $$,
  $$ values ('sold'::text, null::numeric) $$,
  'anuncio vendido aparece sem preco');
select is_empty($$ select * from public.get_listing_by_token(repeat('c', 32)) $$,
  'anuncio removido nao aparece');
select is_empty($$ select * from public.get_listing_by_token(repeat('d', 32)) $$,
  'token desconhecido nao devolve nada');
select is_empty($$ select * from public.get_listing_by_token('x'' or ''1''=''1') $$,
  'token malformado nao devolve nada');
select ok(not exists (select 1 from pg_proc
  where proname = 'get_listing_by_token' and 'sold_price' = any (proargnames)),
  'a funcao nao devolve preco de venda');

select lives_ok($$ insert into public.report_views (vin, share_token, via)
  values ('9BWZZZ377VT004251', null, 'direct') $$,
  'anonimo registra visualizacao direta');
select lives_ok($$ insert into public.report_views (vin, share_token, via)
  values ('9BWZZZ377VT004251', repeat('a', 32), 'share_link') $$,
  'anonimo registra visualizacao pelo link do veiculo');
select throws_ok($$ insert into public.report_views (vin, share_token, via)
  values ('9BGRD08X04G117974', repeat('a', 32), 'share_link') $$,
  '42501', null, 'link de outro veiculo e recusado');
select throws_ok($$ insert into public.report_views (vin, share_token, via)
  values ('9BWZZZ377VT004251', repeat('d', 32), 'qr') $$,
  '42501', null, 'link inexistente e recusado');
reset role;

select is((select count(*)::integer from public.report_views
           where vin = '9BWZZZ377VT004251' and viewed_at >= public.brasilia_day_start()
             and share_token is not distinct from repeat('a', 32)), 1,
  'a visualizacao pelo link ficou atribuida');

select * from finish();
rollback;
