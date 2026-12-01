import type { NorthStarMetrics, WeeklyOrgEvents } from "@/domain/metrics";

/**
 * Leitura das métricas-norte (spec §11). Só o admin da plataforma com MFA
 * consegue: o banco recusa os demais, a tela só antecipa o redirecionamento.
 */
export interface MetricsReader {
  northStar(): Promise<NorthStarMetrics>;
  /** Eventos por semana (de Brasília) por organização, das últimas `weeks` semanas. */
  weeklyEventsByOrganization(weeks: number): Promise<WeeklyOrgEvents[]>;
}
