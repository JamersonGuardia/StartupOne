import type { ServiceItem, ServiceType } from "@/domain/types";

/**
 * Escrita no livro (spec §5). A tela fala com esta interface; a composição
 * fica em index.ts.
 *
 * Contrato para implementações:
 * - `orgId` vem SEMPRE da membership da sessão no servidor, nunca do cliente.
 * - O livro é append-only: não há update nem delete nesta interface. Correção
 *   é um evento novo (C8).
 * - Carimbo de entrada, autor, tipo e nome do atestador são do banco
 *   (supabase/migrations/0006); quem chama não os informa.
 */
export interface NewServiceEventInput {
  orgId: string;
  vin: string;
  odometerKm: number;
  serviceDate: string;
  serviceType: Exclude<ServiceType, "initial_registration" | "ownership_transfer">;
  description: string;
  items: ServiceItem[];
  nextServiceKm: number | null;
  fiscalDoc: { kind: "nfe" | "nfse"; key: string } | null;
  photo: { path: string; hash: string };
  ocr: {
    km: number | null;
    match: "match" | "mismatch" | "unreadable";
    provider: string;
    /** 0 a 1, da cascata de OCR. */
    confidence: number;
    latencyMs: number;
  };
}

export type RecordEventResult =
  | { status: "created"; eventId: string }
  | { status: "rejected"; reason: "km_regression" | "quota" | "duplicate" | "other" };

export interface EventWriter {
  recordService(input: NewServiceEventInput): Promise<RecordEventResult>;
}
