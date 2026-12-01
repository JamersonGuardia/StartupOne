-- O carimbo de hora das tabelas de escrita anônima passa a ser do servidor.
--
-- Antes, quem inseria podia mandar `created_at` (ou `viewed_at`) no passado e
-- escapar da cota do dia (0008), ou no futuro e escapar da retenção (0017).
-- Agora o gatilho de cota grava now() na coluna de tempo antes de contar.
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
  -- Quem decide a hora é o banco, nunca o cliente da API. O dono do banco
  -- (backfill, testes de retenção) continua podendo gravar outra data.
  if coalesce((select auth.role()), '') in ('anon', 'authenticated') then
    new := jsonb_populate_record(new, jsonb_build_object(time_column, now()));
  end if;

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
