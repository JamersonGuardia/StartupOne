/**
 * Tradução entre o formato do banco (snake_case, modelo v2) e o do domínio
 * (camelCase). Isolado do repositório para manter os dois arquivos pequenos
 * e testáveis. A validação Zod acontece DEPOIS deste mapeamento.
 */

export interface VehicleEventRow {
  id: string;
  event_type: string;
  service_type: string | null;
  service_date: string;
  recorded_at: string;
  odometer_km: number;
  attestor_type: string;
  attestor_name: string;
  description: string;
  service_items: string[];
  next_service_km: number | null;
  fiscal_doc_kind: string;
  fiscal_doc_key: string | null;
  fiscal_doc_emitter_cnpj: string | null;
  fiscal_doc_cnpj_mismatch: boolean;
  fiscal_doc_status: string;
  odometer_photo_hash: string | null;
  odometer_ocr_match: string | null;
  corrects_event_id: string | null;
  correction_reason: string | null;
}

export interface RecallRow {
  id: string;
  code: string;
  announced_at: string;
  system: string;
  description: string;
  status: string;
  resolved_by_event_id: string | null;
}

export interface VehicleRow {
  vin: string;
  plate: string;
  make: string;
  model: string;
  model_year: number;
  color: string;
  vehicle_events: VehicleEventRow[];
  recalls: RecallRow[];
}

/**
 * Tipos de evento que o domínio já representa. Estoque e vistoria entram no
 * livro antes de o relatório saber exibi-los; um único evento desses não pode
 * fazer o Zod recusar o histórico inteiro e derrubar o relatório do carro.
 */
const DOMAIN_EVENT_TYPES: ReadonlySet<string> = new Set([
  "service",
  "initial_registration",
  "ownership_transfer",
]);

/** Nota cancelada ou inexistente não é evidência: só estrutura válida ou confirmada. */
const EVIDENCE_STATUSES: ReadonlySet<string> = new Set([
  "structure_valid",
  "confirmed",
]);

/**
 * No banco, `event_type` separa serviço de registro inicial e transferência;
 * no domínio os três ainda dividem `serviceType`. Os demais tipos de evento
 * (estoque, vistoria) só chegam ao domínio quando o relatório v2 os exibir.
 */
function toServiceType(row: VehicleEventRow): string {
  return row.event_type === "service" && row.service_type !== null
    ? row.service_type
    : row.event_type;
}

/** Evidência só existe em evento com nota e foto, gravado pela ponta de escrita. */
function toEvidence(row: VehicleEventRow): object {
  if (
    row.fiscal_doc_kind === "none" ||
    !EVIDENCE_STATUSES.has(row.fiscal_doc_status) ||
    row.fiscal_doc_key === null ||
    row.odometer_photo_hash === null
  ) {
    return {};
  }
  return {
    evidence: {
      fiscalDocKind: row.fiscal_doc_kind,
      fiscalDocKey: row.fiscal_doc_key,
      emitterCnpj: row.fiscal_doc_emitter_cnpj,
      cnpjMismatch: row.fiscal_doc_cnpj_mismatch,
      photoHash: row.odometer_photo_hash,
      ...(row.odometer_ocr_match === null
        ? {}
        : { photoReading: row.odometer_ocr_match }),
    },
  };
}

export function toVehicleEvent(row: VehicleEventRow): object {
  return {
    id: row.id,
    date: row.service_date,
    recordedAt: row.recorded_at,
    odometerKm: row.odometer_km,
    workshop: row.attestor_name,
    attestor: row.attestor_type,
    serviceType: toServiceType(row),
    description: row.description,
    // Lista vazia no banco vira ausência no domínio: "sem itens informados".
    ...(row.service_items.length > 0 ? { items: row.service_items } : {}),
    ...(row.next_service_km === null
      ? {}
      : { nextServiceKm: row.next_service_km }),
    ...toEvidence(row),
    ...(row.corrects_event_id === null
      ? {}
      : { correctsEventId: row.corrects_event_id, correctionReason: row.correction_reason ?? "" }),
  };
}

export function toVehicleHistory(row: VehicleRow): unknown {
  const events = row.vehicle_events
    .filter((event) => DOMAIN_EVENT_TYPES.has(event.event_type))
    .sort((a, b) => a.service_date.localeCompare(b.service_date))
    .map(toVehicleEvent);

  const recalls = row.recalls.map((recall) => ({
    id: recall.id,
    code: recall.code,
    announcedAt: recall.announced_at,
    system: recall.system,
    description: recall.description,
    status: recall.status,
    // Zod rejeita `null` num campo opcional; ausência precisa ser undefined.
    ...(recall.resolved_by_event_id === null
      ? {}
      : { resolvedByRecordId: recall.resolved_by_event_id }),
  }));

  return {
    vehicle: {
      vin: row.vin,
      plate: row.plate,
      make: row.make,
      model: row.model,
      modelYear: row.model_year,
      color: row.color,
    },
    events,
    recalls,
  };
}
