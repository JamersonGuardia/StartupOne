-- Gravação pela API v1 (spec §7). Uma RPC só, atômica: confere a chave,
-- trata a idempotência e grava no livro com a organização DA CHAVE, nunca do
-- corpo. Os triggers de 0006 continuam valendo (carimbo, correção, km, cota).
--
-- Devolve jsonb { status, event_id?, reason? } com o status HTTP decidido
-- aqui, para que replay e conflito não dependam de quem chama.

create or replace function public.api_insert_event(
  p_key_hash text, p_idempotency_key text, p_request_hash text, p_event jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  k record;
  org record;
  prior record;
  claimed boolean;
  new_id uuid := gen_random_uuid();
  doc_kind text := coalesce(p_event ->> 'fiscal_doc_kind', 'none');
  doc_key text := p_event ->> 'fiscal_doc_key';
  result jsonb;
begin
  select v.key_id, v.org_id, v.scopes into k
  from public.verify_api_key(p_key_hash) v;
  if not found then
    return jsonb_build_object('status', 401, 'reason', 'invalid_key');
  end if;
  if not ('events:write' = any (k.scopes)) then
    return jsonb_build_object('status', 403, 'reason', 'missing_scope');
  end if;

  select o.attestor_type, o.display_name, o.cnpj into org
  from public.organizations o where o.id = k.org_id;
  if org.attestor_type is null then
    return jsonb_build_object('status', 403, 'reason', 'org_cannot_attest');
  end if;

  if p_idempotency_key is null or p_idempotency_key !~ '^[A-Za-z0-9_.:-]{8,128}$'
     or p_request_hash is null or p_request_hash !~ '^[a-f0-9]{64}$' then
    return jsonb_build_object('status', 422, 'reason', 'invalid_idempotency_key');
  end if;

  -- Concorrência: a segunda transação com a mesma chave espera a primeira
  -- no índice único e depois cai no ramo do replay.
  insert into public.idempotency_keys (org_id, key, request_hash)
  values (k.org_id, p_idempotency_key, p_request_hash)
  on conflict (org_id, key) do nothing
  returning true into claimed;

  if claimed is null then
    select i.request_hash, i.response_status, i.response_body into prior
    from public.idempotency_keys i
    where i.org_id = k.org_id and i.key = p_idempotency_key;
    if prior.request_hash <> p_request_hash then
      return jsonb_build_object('status', 409, 'reason', 'idempotency_conflict');
    end if;
    return jsonb_build_object('status', 200) || coalesce(prior.response_body, '{}');
  end if;

  begin
    insert into public.vehicle_events (id, vin, event_type, service_type,
      service_date, recorded_at, odometer_km, attestor_type, attestor_name,
      attestor_org_id, source_channel, api_key_id, created_by, description,
      service_items, next_service_km, fiscal_doc_kind, fiscal_doc_key,
      fiscal_doc_status, fiscal_doc_emitter_cnpj, fiscal_doc_cnpj_mismatch,
      corrects_event_id, correction_reason)
    values (new_id, p_event ->> 'vin', 'service', p_event ->> 'service_type',
      (p_event ->> 'service_date')::date, now(), (p_event ->> 'odometer_km')::integer,
      org.attestor_type, org.display_name, k.org_id, 'api', k.key_id, null,
      coalesce(p_event ->> 'description', ''),
      coalesce(array(select jsonb_array_elements_text(p_event -> 'service_items')), '{}'),
      (p_event ->> 'next_service_km')::integer, doc_kind, doc_key,
      case when doc_kind = 'none' then 'not_provided' else 'structure_valid' end,
      case when doc_kind = 'nfe' then substring(doc_key from 7 for 14) end,
      doc_kind = 'nfe' and substring(doc_key from 7 for 14) is distinct from org.cnpj,
      (p_event ->> 'corrects_event_id')::uuid, p_event ->> 'correction_reason');

    if (p_event ->> 'service_date')::date > (now() at time zone 'America/Sao_Paulo')::date then
      raise exception 'data do servico no futuro' using errcode = 'check_violation';
    end if;
  exception
    when check_violation or unique_violation or foreign_key_violation
      or not_null_violation or invalid_text_representation
      or datetime_field_overflow or invalid_datetime_format
      or numeric_value_out_of_range then
      -- Falha não consome a chave de idempotência: o cliente corrige e repete.
      delete from public.idempotency_keys
      where org_id = k.org_id and key = p_idempotency_key;
      return jsonb_build_object('status',
        case when sqlerrm like '%limite diario%' then 429 else 422 end,
        'reason', case
          when sqlerrm like '%limite diario%' then 'quota'
          when sqlerrm like '%regride%' or sqlerrm like '%acima de evento%' then 'km_regression'
          when sqlstate = '23505' then 'duplicate'
          when sqlstate = '23503' then 'not_found'
          else 'invalid' end);
  end;

  result := jsonb_build_object('event_id', new_id);
  update public.idempotency_keys
  set response_status = 201, response_body = result
  where org_id = k.org_id and key = p_idempotency_key;

  return jsonb_build_object('status', 201) || result;
end $$;

revoke execute on function public.api_insert_event(text, text, text, jsonb) from public;
grant execute on function public.api_insert_event(text, text, text, jsonb) to anon, authenticated;
