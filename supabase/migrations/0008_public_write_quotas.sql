-- Limites de escrita nas tabelas de insert anônimo.
--
-- O limite é por chave de negócio (placa, veículo), não por pessoa: o
-- projeto não guarda IP para fazer throttle. Proteção por IP é da borda
-- (firewall da Vercel, A8). O dia é o civil de Brasília.

create or replace function public.brasilia_day_start()
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select date_trunc('day', now() at time zone 'America/Sao_Paulo')
           at time zone 'America/Sao_Paulo';
$$;

-- Um único gatilho genérico: TG_ARGV traz a coluna da chave, o limite por
-- chave e o limite global do dia.
create or replace function public.enforce_public_write_quota()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  key_column text := tg_argv[0];
  per_key_limit integer := tg_argv[1]::integer;
  global_limit integer := tg_argv[2]::integer;
  time_column text := tg_argv[3];
  key_value text;
  same_key integer;
  today_total integer;
begin
  execute format('select ($1).%I::text', key_column) into key_value using new;

  execute format(
    'select count(*) from %I.%I where %I::text = $1 and %I >= $2',
    tg_table_schema, tg_table_name, key_column, time_column)
    into same_key using key_value, public.brasilia_day_start();

  if same_key >= per_key_limit then
    raise exception 'limite diario atingido para este identificador'
      using errcode = 'check_violation';
  end if;

  execute format(
    'select count(*) from %I.%I where %I >= $1',
    tg_table_schema, tg_table_name, time_column)
    into today_total using public.brasilia_day_start();

  if today_total >= global_limit then
    raise exception 'limite diario global atingido'
      using errcode = 'check_violation';
  end if;
  return new;
end $$;

revoke execute on function public.enforce_public_write_quota() from public, anon, authenticated;

drop trigger if exists search_log_quota on public.search_log;
create trigger search_log_quota
  before insert on public.search_log
  for each row execute function public.enforce_public_write_quota(
    'identifier', '30', '20000', 'created_at');

drop trigger if exists vehicle_interest_quota on public.vehicle_interest;
create trigger vehicle_interest_quota
  before insert on public.vehicle_interest
  for each row execute function public.enforce_public_write_quota(
    'plate', '10', '2000', 'created_at');

drop trigger if exists report_views_quota on public.report_views;
create trigger report_views_quota
  before insert on public.report_views
  for each row execute function public.enforce_public_write_quota(
    'vin', '200', '50000', 'viewed_at');

drop trigger if exists titular_requests_quota on public.titular_requests;
create trigger titular_requests_quota
  before insert on public.titular_requests
  -- Canal exigido pela LGPD: o limite é só por e-mail. O teto global fica
  -- alto para não virar um jeito de calar o canal; volume é contido na
  -- borda (Turnstile e firewall).
  for each row execute function public.enforce_public_write_quota(
    'email', '5', '100000', 'created_at');
