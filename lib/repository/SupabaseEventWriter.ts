import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  EventWriter,
  NewServiceEventInput,
  RecordEventResult,
} from "./EventWriter";

/**
 * Grava no livro com a SESSÃO do membro, nunca com chave privilegiada. A
 * policy exige organização da membership e MFA (`aal2`); os triggers impõem
 * carimbo, atestador, km monotônico e cota. Este código não tem como gravar
 * em nome de outra organização, mesmo que tentasse.
 */
export class SupabaseEventWriter implements EventWriter {
  constructor(private readonly client: SupabaseClient) {}

  async recordService(input: NewServiceEventInput): Promise<RecordEventResult> {
    const eventId = crypto.randomUUID();
    const { error } = await this.client.from("vehicle_events").insert({
      id: eventId,
      vin: input.vin,
      event_type: "service",
      service_type: input.serviceType,
      service_date: input.serviceDate,
      odometer_km: input.odometerKm,
      // O trigger troca pelos valores da organização; mandar algo válido só
      // satisfaz o NOT NULL antes dele rodar.
      attestor_type: "independent_workshop",
      attestor_name: "-",
      attestor_org_id: input.orgId,
      source_channel: "app",
      description: input.description,
      service_items: input.items,
      next_service_km: input.nextServiceKm,
      fiscal_doc_kind: input.fiscalDoc?.kind ?? "none",
      fiscal_doc_key: input.fiscalDoc?.key ?? null,
      fiscal_doc_status: input.fiscalDoc === null ? "not_provided" : "structure_valid",
      odometer_photo_path: input.photo.path,
      odometer_photo_hash: input.photo.hash,
      odometer_ocr_km: input.ocr.km,
      odometer_ocr_match: input.ocr.match,
      odometer_ocr_provider: input.ocr.provider,
      // numeric(4,3) no banco: três casas decimais.
      odometer_ocr_confidence: Math.round(input.ocr.confidence * 1000) / 1000,
      odometer_ocr_latency_ms: input.ocr.latencyMs,
    });

    if (error === null) {
      return { status: "created", eventId };
    }
    return { status: "rejected", reason: classify(error.code, error.message) };
  }
}

/** Traduz o erro do banco sem repassar a mensagem dele para a tela. */
function classify(code: string, message: string): Extract<RecordEventResult, { status: "rejected" }>["reason"] {
  if (code === "23505") return "duplicate";
  if (message.includes("regride") || message.includes("acima de evento")) return "km_regression";
  if (message.includes("limite diario")) return "quota";
  return "other";
}
