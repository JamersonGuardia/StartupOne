-- Carimbo de hora das tabelas de escrita anônima é do servidor.
begin;
select plan(4);

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
insert into public.search_log (identifier, kind, found, created_at)
values ('ZZZ9Z99', 'plate', false, '2001-01-01');
insert into public.vehicle_interest (plate, email, created_at)
values ('ZZZ9Z99', 'teste@exemplo.test', '2999-01-01');
insert into public.titular_requests (request_type, full_name, email, created_at)
values ('access', 'Pessoa Teste', 'titular@exemplo.test', '2001-01-01');
insert into public.report_views (vin, via, viewed_at)
values ('9BWZZZ377VT004251', 'direct', '2001-01-01');
reset role;

select ok((select created_at > now() - interval '1 minute' from public.search_log
           where identifier = 'ZZZ9Z99'), 'consulta: data no passado vira agora');
select ok((select created_at < now() + interval '1 minute' from public.vehicle_interest
           where email = 'teste@exemplo.test'), 'interesse: data no futuro vira agora');
select ok((select created_at > now() - interval '1 minute' from public.titular_requests
           where email = 'titular@exemplo.test'), 'titular: data no passado vira agora');
select ok((select max(viewed_at) > now() - interval '1 minute' from public.report_views
           where vin = '9BWZZZ377VT004251'), 'visualizacao: data no passado vira agora');

select * from finish();
rollback;
