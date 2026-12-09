import { toBrasiliaDay } from "./calendarDay";
import { resolveCorrections } from "./corrections";
import type { VehicleEvent } from "./types";

/**
 * Verificações de integridade da própria linha do tempo — complementares à
 * detecção de anomalia de km. Não acusam fraude de odômetro: apontam registros
 * suspeitos de retroatividade, lacunas e correções que o comprador precisa
 * conhecer. Funções puras, sem I/O e sem Date.now().
 */

export type IntegritySeverity = "alert" | "notice";

interface BaseIssue {
  severity: IntegritySeverity;
  eventId: string;
}

export type IntegrityIssue =
  | (BaseIssue & {
      type: "future_service_date";
      serviceDate: string;
      recordedAt: string;
    })
  | (BaseIssue & {
      type: "backdated_event";
      serviceDate: string;
      recordedAt: string;
      delayDays: number;
    })
  | (BaseIssue & {
      type: "history_gap";
      previousEventId: string;
      previousDate: string;
      currentDate: string;
      gapMonths: number;
    })
  | (BaseIssue & {
      type: "declared_correction";
      correctedEventId: string;
      reason: string;
    });

/** Acima disso, o registro entrou tarde demais para ser rotina de oficina. */
export const BACKDATING_TOLERANCE_DAYS = 90;

/** Dois anos sem nenhum registro é lacuna relevante para quem vai comprar. */
export const MAX_HISTORY_GAP_DAYS = 730;

const MS_PER_DAY = 86_400_000;
const DAYS_PER_MONTH = 30.44;

function daysBetween(earlierIso: string, laterIso: string): number {
  return Math.round(
    (Date.parse(laterIso) - Date.parse(earlierIso)) / MS_PER_DAY,
  );
}

/**
 * Quando o serviço entrou no histórico pela primeira vez. Uma correção entra
 * dias depois do original, mas o serviço não ficou mais retroativo por isso:
 * a retroatividade se mede pelo primeiro elo da cadeia.
 */
function firstRecordedAt(
  event: VehicleEvent,
  byId: ReadonlyMap<string, VehicleEvent>,
): string {
  let current = event;
  const visited = new Set<string>([current.id]);
  let original = current.correctsEventId ? byId.get(current.correctsEventId) : undefined;
  while (original && !visited.has(original.id)) {
    visited.add(original.id);
    current = original;
    original = current.correctsEventId ? byId.get(current.correctsEventId) : undefined;
  }
  return current.recordedAt;
}

export function detectIntegrityIssues(
  events: readonly VehicleEvent[],
): IntegrityIssue[] {
  const byId = new Map(events.map((event) => [event.id, event]));
  // Retroatividade e lacunas olham só o que vale: um registro corrigido não
  // conta duas vezes nem abre lacuna falsa.
  const sorted = [...resolveCorrections(events).effective].sort((a, b) =>
    a.date.localeCompare(b.date),
  );
  const issues: IntegrityIssue[] = [];

  for (const event of sorted) {
    const recordedAt = firstRecordedAt(event, byId);
    // O carimbo tem hora, mas a regra é por dia: o horário em que o evento
    // foi gravado não pode torná-lo retroativo nem futuro.
    const delayDays = daysBetween(event.date, toBrasiliaDay(recordedAt));
    const base = { severity: "alert", eventId: event.id, serviceDate: event.date, recordedAt } as const;

    if (delayDays < 0) {
      // Serviço declarado para depois do próprio registro: impossível.
      issues.push({ type: "future_service_date", ...base });
    } else if (delayDays > BACKDATING_TOLERANCE_DAYS) {
      issues.push({ type: "backdated_event", ...base, delayDays });
    }
  }

  for (let i = 1; i < sorted.length; i++) {
    const previous = sorted[i - 1];
    const current = sorted[i];
    const gapDays = daysBetween(previous.date, current.date);

    if (gapDays > MAX_HISTORY_GAP_DAYS) {
      issues.push({
        type: "history_gap",
        severity: "notice",
        eventId: current.id,
        previousEventId: previous.id,
        previousDate: previous.date,
        currentDate: current.date,
        gapMonths: Math.round(gapDays / DAYS_PER_MONTH),
      });
    }
  }

  // Correção é transparência, não suspeita: aparece como observação, com o
  // motivo declarado por quem corrigiu.
  for (const event of events) {
    const target = event.correctsEventId;
    if (target && target !== event.id && byId.has(target)) {
      issues.push({
        type: "declared_correction",
        severity: "notice",
        eventId: event.id,
        correctedEventId: target,
        reason: event.correctionReason ?? "",
      });
    }
  }

  return issues;
}
