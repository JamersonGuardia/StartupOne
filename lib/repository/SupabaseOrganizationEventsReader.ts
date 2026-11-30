import type { SupabaseClient } from "@supabase/supabase-js";
import type { ServiceType } from "@/domain/types";
import type {
  OrganizationEventSummary,
  OrganizationEventsReader,
} from "./OrganizationEventsReader";

const SELECT = `
  id, vin, event_type, service_type, service_date, recorded_at, odometer_km,
  fiscal_doc_key, fiscal_doc_cnpj_mismatch,
  vehicles ( plate, make, model, model_year )
`;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface Row {
  id: string;
  vin: string;
  event_type: string;
  service_type: string | null;
  service_date: string;
  recorded_at: string;
  odometer_km: number;
  fiscal_doc_key: string | null;
  fiscal_doc_cnpj_mismatch: boolean;
  vehicles: { plate: string; make: string; model: string; model_year: number } | null;
}

function toSummary(row: Row): OrganizationEventSummary {
  return {
    id: row.id,
    vin: row.vin,
    plate: row.vehicles?.plate ?? "",
    vehicleLabel:
      row.vehicles === null
        ? ""
        : `${row.vehicles.make} ${row.vehicles.model} ${row.vehicles.model_year}`,
    serviceDate: row.service_date,
    recordedAt: row.recorded_at,
    odometerKm: row.odometer_km,
    serviceType: (row.service_type ?? row.event_type) as ServiceType,
    fiscalDocKey: row.fiscal_doc_key ?? "",
    cnpjMismatch: row.fiscal_doc_cnpj_mismatch,
  };
}

export class SupabaseOrganizationEventsReader implements OrganizationEventsReader {
  constructor(private readonly client: SupabaseClient) {}

  async listByOrganization(orgId: string): Promise<OrganizationEventSummary[]> {
    const { data, error } = await this.client
      .from("vehicle_events")
      .select(SELECT)
      .eq("attestor_org_id", orgId)
      .order("recorded_at", { ascending: false })
      .limit(50);

    if (error !== null) {
      throw new Error("Falha ao listar os eventos da organização.");
    }
    return (data as unknown as Row[]).map(toSummary);
  }

  async getForOrganization(
    eventId: string,
    orgId: string,
  ): Promise<OrganizationEventSummary | null> {
    // Id fora do formato nem chega ao banco: o Postgres recusaria com erro.
    if (!UUID.test(eventId)) {
      return null;
    }
    const { data, error } = await this.client
      .from("vehicle_events")
      .select(SELECT)
      .eq("id", eventId)
      .eq("attestor_org_id", orgId)
      .maybeSingle();

    if (error !== null) {
      throw new Error("Falha ao carregar o evento.");
    }
    return data === null ? null : toSummary(data as unknown as Row);
  }
}
