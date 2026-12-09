import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { VehicleHistory } from "@/domain/types";
import { vehicleHistorySchema } from "@/lib/schema";
import { toVehicleHistory, type VehicleRow } from "./supabaseMapper";
import type { VehicleRepository } from "./VehicleRepository";

/**
 * Lê o histórico do Supabase (Postgres). Mesma interface do repositório de
 * fixtures — trocar um pelo outro não toca em nada de app/ ou components/.
 *
 * Usa a chave publicável com Row Level Security: para quem não tem sessão as
 * policies só permitem SELECT. Nenhuma chave que ignore RLS entra no código.
 */

const SELECT = `
  vin, plate, make, model, model_year, color,
  vehicle_events ( id, event_type, service_type, service_date, recorded_at,
                   odometer_km, attestor_type, attestor_name, description,
                   service_items, next_service_km, fiscal_doc_kind,
                   fiscal_doc_key, fiscal_doc_emitter_cnpj,
                   fiscal_doc_cnpj_mismatch, fiscal_doc_status,
                   odometer_photo_hash,
                   odometer_ocr_match, corrects_event_id, correction_reason ),
  recalls ( id, code, announced_at, system, description, status,
            resolved_by_event_id )
`;

export class SupabaseVehicleRepository implements VehicleRepository {
  private readonly client: SupabaseClient;

  constructor(url: string, anonKey: string) {
    this.client = createClient(url, anonKey, {
      auth: { persistSession: false },
    });
  }

  getByPlate(plate: string): Promise<VehicleHistory | null> {
    return this.fetchOne("plate", plate);
  }

  getByVin(vin: string): Promise<VehicleHistory | null> {
    return this.fetchOne("vin", vin);
  }

  private async fetchOne(
    column: "plate" | "vin",
    value: string,
  ): Promise<VehicleHistory | null> {
    const { data, error } = await this.client
      .from("vehicles")
      .select(SELECT)
      .eq(column, value)
      .maybeSingle();

    if (error !== null) {
      throw new Error(`Falha ao consultar o histórico: ${error.message}`);
    }
    if (data === null) {
      return null;
    }

    // Dado externo nunca é renderizado sem validação — mesmo schema dos
    // fixtures, para que as duas fontes produzam exatamente o mesmo tipo.
    return vehicleHistorySchema.parse(toVehicleHistory(data as VehicleRow));
  }
}
