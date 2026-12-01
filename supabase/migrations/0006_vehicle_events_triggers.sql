-- Regras do livro que valem também para quem chama a API REST direto com a
-- sessão (spec §4.2). Os triggers rodam em ordem alfabética do nome; o
-- prefixo numérico garante: carimbo, correção, km, cota.

-- ── 10. Carimbo do servidor ───────────────────────────────────────────
-- Para quem grava pela sessão, tudo o que decide a confiança do evento vem
-- do banco, não do cliente: quando entrou, quem gravou, que tipo de
-- atestador a organização é, o CNPJ embutido na NF-e e se ele bate com o da
-- organização. O seed e as RPCs (sem papel de cliente no JWT) passam direto.
create or replace function public.stamp_vehicle_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  org record;
begin
  if coalesce((select auth.role()), '') not in ('authenticated', 'anon') then
    return new;
  end if;

  select o.attestor_type, o.display_name, o.cnpj into org
  from public.organizations o
  where o.id = new.attestor_org_id;

  if not found or org.attestor_type is null then
    raise exception 'organizacao inexistente ou que nao atesta eventos'
      using errcode = 'check_violation';
  end if;

  new.recorded_at := now();
  new.created_by := (select auth.uid());
  new.attestor_type := org.attestor_type;
  new.attestor_name := org.display_name;

  -- Confirmação online da nota é trabalho do servidor (C13), nunca do cliente.
  if new.fiscal_doc_status not in ('not_provided', 'structure_valid') then
    raise exception 'status do documento fiscal nao pode ser informado pelo cliente'
      using errcode = 'check_violation';
  end if;

  -- Só a NF-e traz o CNPJ do emitente na chave; em qualquer outro caso o
  -- cliente não informa emitente.
  new.fiscal_doc_emitter_cnpj := case
    when new.fiscal_doc_kind = 'nfe' then substring(new.fiscal_doc_key from 7 for 14)
  end;

  -- Campos de importação (XML, RENAVE) não existem no canal da sessão.
  new.evidence_hash := null;
  new.odometer_measured_at := null;

  -- Serviço no futuro não existe: o dia declarado é no máximo hoje em Brasília.
  if new.service_date > (now() at time zone 'America/Sao_Paulo')::date then
    raise exception 'data do servico no futuro' using errcode = 'check_violation';
  end if;

  -- A foto precisa estar onde a spec manda (org/vin/<sha256>.<ext>) e ter
  -- sido enviada de fato ao bucket: sem isso o hash seria só um texto.
  if new.odometer_photo_hash is not null then
    if new.odometer_photo_path is null
       or new.odometer_photo_path !~ (
         '^' || new.attestor_org_id::text || '/' || new.vin || '/'
         || new.odometer_photo_hash || '\.(jpg|jpeg|png|webp)$') then
      raise exception 'caminho da foto fora do padrao org/vin/hash'
        using errcode = 'check_violation';
    end if;
    if not exists (
      select 1 from storage.objects o
      where o.bucket_id = 'odometer-photos' and o.name = new.odometer_photo_path
    ) then
      raise exception 'foto do odometro nao encontrada no armazenamento'
        using errcode = 'check_violation';
    end if;
  elsif new.odometer_photo_path is not null then
    raise exception 'caminho de foto sem hash' using errcode = 'check_violation';
  end if;

  -- O resultado do OCR (odometer_ocr_*) continua vindo do servidor do app,
  -- que roda com a sessão do membro: o banco não distingue os dois. Fica
  -- atestado pela organização, como a própria foto (ver SECURITY.md).
  new.fiscal_doc_cnpj_mismatch :=
    new.fiscal_doc_emitter_cnpj is not null
    and new.fiscal_doc_emitter_cnpj is distinct from org.cnpj;

  return new;
end $$;

drop trigger if exists vehicle_events_10_stamp on public.vehicle_events;
create trigger vehicle_events_10_stamp
  before insert on public.vehicle_events
  for each row execute function public.stamp_vehicle_event();

-- ── 20. Regras de correção ────────────────────────────────────────────
-- O original existe, é do mesmo veículo e da mesma organização, entrou há no
-- máximo 30 dias e não foi corrigido ainda (cadeia linear: o índice único
-- abaixo fecha a corrida entre duas correções simultâneas).
create unique index if not exists vehicle_events_single_correction_uniq
  on public.vehicle_events (corrects_event_id)
  where corrects_event_id is not null;

create or replace function public.enforce_correction_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  original record;
begin
  if new.corrects_event_id is null then
    return new;
  end if;

  select e.vin, e.attestor_org_id, e.recorded_at into original
  from public.vehicle_events e
  where e.id = new.corrects_event_id;

  if not found then
    raise exception 'evento corrigido inexistente' using errcode = 'check_violation';
  end if;
  if original.vin <> new.vin then
    raise exception 'correcao precisa ser do mesmo veiculo' using errcode = 'check_violation';
  end if;
  if original.attestor_org_id is distinct from new.attestor_org_id then
    raise exception 'so quem gravou o evento pode corrigi-lo' using errcode = 'check_violation';
  end if;
  if new.recorded_at - original.recorded_at > interval '30 days' then
    raise exception 'prazo de correcao (30 dias) encerrado' using errcode = 'check_violation';
  end if;
  return new;
end $$;

drop trigger if exists vehicle_events_20_correction on public.vehicle_events;
create trigger vehicle_events_20_correction
  before insert on public.vehicle_events
  for each row execute function public.enforce_correction_rules();

-- ── 30. Km monotônico sobre os eventos efetivos ───────────────────────
-- Só para eventos de organização: o histórico importado PODE conter a
-- fraude (é o que o relatório denuncia); o que não se admite é fraude nova.
-- Efetivo = não corrigido por ninguém e diferente do que está sendo corrigido.
create or replace function public.enforce_monotonic_odometer_v2()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  last_km integer;
  next_km integer;
begin
  if new.attestor_org_id is null then
    return new;
  end if;

  select max(e.odometer_km) into last_km
  from public.vehicle_events e
  where e.vin = new.vin
    and e.service_date <= new.service_date
    and e.id is distinct from new.corrects_event_id
    and not exists (
      select 1 from public.vehicle_events c where c.corrects_event_id = e.id
    );

  if last_km is not null and new.odometer_km < last_km then
    raise exception 'quilometragem regride: ultimo evento e % km, recebido % km',
      last_km, new.odometer_km
      using errcode = 'check_violation';
  end if;

  -- O outro lado: um evento declarado no passado não pode ter km maior que o
  -- de um evento efetivo posterior. Sem isso, a data retroativa contornaria
  -- a regra acima.
  select min(e.odometer_km) into next_km
  from public.vehicle_events e
  where e.vin = new.vin
    and e.service_date > new.service_date
    and e.id is distinct from new.corrects_event_id
    and not exists (
      select 1 from public.vehicle_events c where c.corrects_event_id = e.id
    );

  if next_km is not null and new.odometer_km > next_km then
    raise exception 'quilometragem acima de evento posterior: % km depois, recebido % km',
      next_km, new.odometer_km
      using errcode = 'check_violation';
  end if;
  return new;
end $$;

drop trigger if exists vehicle_events_30_monotonic on public.vehicle_events;
create trigger vehicle_events_30_monotonic
  before insert on public.vehicle_events
  for each row execute function public.enforce_monotonic_odometer_v2();

-- ── 40. Cota diária por organização ───────────────────────────────────
-- Append-only: evento ruim não se apaga, então a defesa vem antes da
-- escrita. O dia é o civil de Brasília.
create or replace function public.enforce_org_daily_quota()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  today_count integer;
  day_start timestamptz :=
    date_trunc('day', now() at time zone 'America/Sao_Paulo')
      at time zone 'America/Sao_Paulo';
begin
  if new.attestor_org_id is null then
    return new;
  end if;

  select count(*) into today_count
  from public.vehicle_events e
  where e.attestor_org_id = new.attestor_org_id
    and e.recorded_at >= day_start;

  if today_count >= 50 then
    raise exception 'limite diario de 50 eventos atingido para esta organizacao'
      using errcode = 'check_violation';
  end if;
  return new;
end $$;

drop trigger if exists vehicle_events_40_quota on public.vehicle_events;
create trigger vehicle_events_40_quota
  before insert on public.vehicle_events
  for each row execute function public.enforce_org_daily_quota();

-- Funções de trigger não são chamáveis pela API.
revoke execute on function public.stamp_vehicle_event() from public, anon, authenticated;
revoke execute on function public.enforce_correction_rules() from public, anon, authenticated;
revoke execute on function public.enforce_monotonic_odometer_v2() from public, anon, authenticated;
revoke execute on function public.enforce_org_daily_quota() from public, anon, authenticated;
