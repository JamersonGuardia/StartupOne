import { describe, expect, it } from "vitest";
import {
  toVehicleHistory,
  type VehicleEventRow,
  type VehicleRow,
} from "@/lib/repository/supabaseMapper";
import { vehicleHistorySchema } from "@/lib/schema";

function eventRow(change: Partial<VehicleEventRow> = {}): VehicleEventRow {
  return {
    id: "6f1d2c3b-0000-4000-8000-000000000001",
    event_type: "service",
    service_type: "scheduled_maintenance",
    service_date: "2025-02-20",
    recorded_at: "2025-02-21T13:45:12.123456-03:00",
    odometer_km: 20180,
    attestor_type: "independent_workshop",
    attestor_name: "Oficina Teste",
    description: "",
    service_items: [],
    next_service_km: null,
    fiscal_doc_kind: "none",
    fiscal_doc_key: null,
    fiscal_doc_emitter_cnpj: null,
    fiscal_doc_cnpj_mismatch: false,
    fiscal_doc_status: "not_provided",
    odometer_photo_hash: null,
    odometer_ocr_match: null,
    corrects_event_id: null,
    correction_reason: null,
    ...change,
  };
}

function parse(events: VehicleEventRow[]) {
  const row: VehicleRow = {
    vin: "9BWZZZ377VT004251",
    plate: "BRA0S17",
    make: "Volkswagen",
    model: "T-Cross",
    model_year: 2023,
    color: "Cinza",
    vehicle_events: events,
    recalls: [],
  };
  return vehicleHistorySchema.parse(toVehicleHistory(row));
}

describe("toVehicleHistory (modelo v2)", () => {
  it("traduz um serviço e mantém o carimbo completo", () => {
    const [event] = parse([eventRow()]).events;
    expect(event).toMatchObject({
      serviceType: "scheduled_maintenance",
      workshop: "Oficina Teste",
      recordedAt: "2025-02-21T13:45:12.123456-03:00",
    });
    expect(event.evidence).toBeUndefined();
  });

  it("leva registro inicial e transferência para o serviceType do domínio", () => {
    const events = parse([
      eventRow({ event_type: "initial_registration", service_type: null }),
      eventRow({ event_type: "ownership_transfer", service_type: null, service_date: "2026-01-01" }),
    ]).events;
    expect(events.map((e) => e.serviceType)).toEqual([
      "initial_registration",
      "ownership_transfer",
    ]);
  });

  it("aceita a loja de seminovos como atestadora", () => {
    expect(parse([eventRow({ attestor_type: "reseller" })]).events[0].attestor).toBe(
      "reseller",
    );
  });

  it("monta a evidência de uma NFS-e, que não traz emitente", () => {
    const [event] = parse([
      eventRow({
        fiscal_doc_kind: "nfse",
        fiscal_doc_key: "1".repeat(50),
        fiscal_doc_status: "structure_valid",
        odometer_photo_hash: "a".repeat(64),
        odometer_ocr_match: "match",
      }),
    ]).events;
    expect(event.evidence).toEqual({
      fiscalDocKind: "nfse",
      fiscalDocKey: "1".repeat(50),
      emitterCnpj: null,
      cnpjMismatch: false,
      photoHash: "a".repeat(64),
      photoReading: "match",
    });
  });

  it("ordena os eventos pela data do serviço", () => {
    const events = parse([
      eventRow({ id: "b", service_date: "2025-06-01" }),
      eventRow({ id: "a", service_date: "2024-06-01" }),
    ]).events;
    expect(events.map((e) => e.id)).toEqual(["a", "b"]);
  });

  it("ignora tipos de evento que o relatório ainda não exibe, sem derrubar o histórico", () => {
    const events = parse([
      eventRow({ id: "a" }),
      eventRow({ id: "b", event_type: "stock_entry", service_type: null }),
    ]).events;
    expect(events.map((e) => e.id)).toEqual(["a"]);
  });

  it("não mostra como evidência uma nota cancelada", () => {
    const [event] = parse([
      eventRow({
        fiscal_doc_kind: "nfse",
        fiscal_doc_key: "1".repeat(50),
        fiscal_doc_status: "cancelled",
        odometer_photo_hash: "a".repeat(64),
      }),
    ]).events;
    expect(event.evidence).toBeUndefined();
  });

  it("traz a correção com o evento corrigido e o motivo", () => {
    const [, fix] = parse([
      eventRow({ id: "a" }),
      eventRow({ id: "b", corrects_event_id: "a", correction_reason: "km digitado errado" }),
    ]).events;
    expect(fix.correctsEventId).toBe("a");
    expect(fix.correctionReason).toBe("km digitado errado");
  });
});
