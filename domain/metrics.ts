/**
 * Métricas-norte do piloto (spec §11) e as metas de 90 dias. Funções puras:
 * a leitura vem do banco, aqui só se decide se a meta foi batida.
 */

export interface SaleGroup {
  count: number;
  avgDays: number | null;
  avgPriceRatio: number | null;
}

export interface NorthStarMetrics {
  activeListings: number;
  readingsPerVehicleYear: number | null;
  /** Fração de 0 a 1. */
  fleetShareTwoPlus: number | null;
  /** Fração de 0 a 1, sem contar o seed. */
  nonAppShare: number | null;
  viewsPerListing: number | null;
  /** null enquanto o app não grava o início do fluxo (C9). */
  medianRegistrationSeconds: number | null;
  sales: { withHistory: SaleGroup | null; withoutHistory: SaleGroup | null };
}

export interface WeeklyOrgEvents {
  orgId: string;
  orgName: string;
  /** Segunda-feira da semana, no fuso de Brasília (YYYY-MM-DD). */
  weekStart: string;
  events: number;
}

export type TargetStatus = "met" | "not_met" | "no_data" | "manual";

/** Valor estritamente acima do piso; sem dado, não há como avaliar. */
export function aboveTarget(value: number | null, floor: number): TargetStatus {
  if (value === null) return "no_data";
  return value > floor ? "met" : "not_met";
}

export function belowTarget(value: number | null, ceiling: number): TargetStatus {
  if (value === null) return "no_data";
  return value < ceiling ? "met" : "not_met";
}

/** Agrupa a série por organização, mantendo a ordem das semanas. */
export function seriesByOrganization(
  rows: WeeklyOrgEvents[],
): Map<string, WeeklyOrgEvents[]> {
  const series = new Map<string, WeeklyOrgEvents[]>();
  for (const row of rows) {
    const list = series.get(row.orgId) ?? [];
    list.push(row);
    series.set(row.orgId, list);
  }
  for (const list of series.values()) {
    list.sort((a, b) => a.weekStart.localeCompare(b.weekStart));
  }
  return series;
}

/** "Sem queda por 8 semanas": nenhuma organização gravou menos que na semana anterior. */
export function weeklyWithoutDrop(rows: WeeklyOrgEvents[]): TargetStatus {
  if (rows.length === 0) return "no_data";
  for (const list of seriesByOrganization(rows).values()) {
    for (let i = 1; i < list.length; i += 1) {
      if (list[i].events < list[i - 1].events) return "not_met";
    }
  }
  return "met";
}

/** Diferença mensurável: os dois grupos têm venda e diferem em prazo ou preço. */
export function salesDifference(sales: NorthStarMetrics["sales"]): TargetStatus {
  const { withHistory, withoutHistory } = sales;
  if (withHistory === null || withoutHistory === null) return "no_data";
  if (withHistory.count === 0 || withoutHistory.count === 0) return "no_data";
  const differs =
    withHistory.avgDays !== withoutHistory.avgDays ||
    withHistory.avgPriceRatio !== withoutHistory.avgPriceRatio;
  return differs ? "met" : "not_met";
}
