import type { ServiceType } from "@/domain/types";

/**
 * Leitura dos eventos da PRÓPRIA organização. Separada do VehicleRepository
 * porque a pergunta é outra: não é "a vida deste veículo", é "o que nós
 * gravamos". Restrita por `orgId` aqui e, de novo, pela membership na tela.
 */
export interface OrganizationEventSummary {
  id: string;
  vin: string;
  plate: string;
  vehicleLabel: string;
  serviceDate: string;
  /** Instante ISO 8601 completo, como em `VehicleEvent.recordedAt`. */
  recordedAt: string;
  odometerKm: number;
  serviceType: ServiceType;
  /** Chave da nota; vazia quando o evento foi gravado sem documento fiscal. */
  fiscalDocKey: string;
  cnpjMismatch: boolean;
}

export interface OrganizationEventsReader {
  /** Mais recentes primeiro. */
  listByOrganization(orgId: string): Promise<OrganizationEventSummary[]>;
  /** null quando o evento não existe ou é de outra organização. */
  getForOrganization(
    eventId: string,
    orgId: string,
  ): Promise<OrganizationEventSummary | null>;
}
