import { describe, expect, it } from "vitest";
import { detectOdometerAnomalies } from "@/domain/anomaly";
import { resolveCorrections } from "@/domain/corrections";
import { BACKDATING_TOLERANCE_DAYS, detectIntegrityIssues } from "@/domain/integrity";
import type { VehicleEvent } from "@/domain/types";

function event(
  id: string,
  date: string,
  odometerKm: number,
  extra: Partial<VehicleEvent> = {},
): VehicleEvent {
  return {
    id,
    date,
    recordedAt: `${date}T10:00:00-03:00`,
    odometerKm,
    workshop: "Oficina Teste",
    attestor: "independent_workshop",
    serviceType: "other",
    description: "registro de teste",
    ...extra,
  };
}

/** Km digitado com um zero a mais, corrigido pela oficina dias depois. */
const typo = [
  event("a", "2023-01-10", 30000),
  event("b", "2024-01-10", 450000),
  event("c", "2025-01-10", 60000),
  event("b2", "2024-01-10", 45000, {
    recordedAt: "2024-01-25T09:00:00-03:00",
    correctsEventId: "b",
    correctionReason: "km digitado com um zero a mais",
  }),
];

describe("eventos efetivos nos alertas (C4)", () => {
  it("sem a correção, o km errado gera alerta de fraude", () => {
    expect(detectOdometerAnomalies(typo.slice(0, 3)).length).toBeGreaterThan(0);
  });

  it("um km corrigido deixa de gerar alerta de fraude", () => {
    const { effective } = resolveCorrections(typo);
    expect(detectOdometerAnomalies(effective)).toEqual([]);
  });
});

describe("detectIntegrityIssues com correções", () => {
  it("declara a correção como observação, com o motivo", () => {
    expect(detectIntegrityIssues(typo)).toEqual([
      {
        type: "declared_correction",
        severity: "notice",
        eventId: "b2",
        correctedEventId: "b",
        reason: "km digitado com um zero a mais",
      },
    ]);
  });

  it("mede a retroatividade da correção pelo primeiro registro do serviço", () => {
    const serviceDay = "2024-01-10";
    // O original entrou 80 dias depois do serviço (dentro da tolerância); a
    // correção, 25 dias depois do original, passaria da tolerância sozinha.
    const original = event("o", serviceDay, 20000, { recordedAt: "2024-03-30T10:00:00-03:00" });
    const fix = event("o2", serviceDay, 21000, {
      recordedAt: "2024-04-24T10:00:00-03:00",
      correctsEventId: "o",
      correctionReason: "km lido errado no painel",
    });
    const issues = detectIntegrityIssues([original, fix]);
    expect(BACKDATING_TOLERANCE_DAYS).toBeLessThan(105);
    expect(issues.map((issue) => issue.type)).toEqual(["declared_correction"]);
  });

  it("o evento corrigido não abre lacuna nem conta duas vezes", () => {
    const events = [
      event("a", "2020-01-10", 10000),
      event("b", "2023-06-10", 40000),
      event("b2", "2021-06-10", 25000, {
        recordedAt: "2023-06-20T10:00:00-03:00",
        correctsEventId: "b",
        correctionReason: "data do serviço errada",
      }),
    ];
    const types = detectIntegrityIssues(events).map((issue) => issue.type);
    expect(types).not.toContain("history_gap");
  });

  it("ignora a correção que aponta para si mesma ou para fora da lista", () => {
    const events = [
      event("a", "2024-01-10", 10000, { correctsEventId: "a", correctionReason: "x".repeat(10) }),
      event("z", "2024-02-10", 11000, { correctsEventId: "fora", correctionReason: "x".repeat(10) }),
    ];
    expect(detectIntegrityIssues(events)).toEqual([]);
  });
});
