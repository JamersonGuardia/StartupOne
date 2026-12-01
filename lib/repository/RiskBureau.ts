import type { RiskReport } from "@/domain/risk";

/**
 * Consulta de leilão, sinistro, roubo, gravame e débitos (spec §5).
 *
 * Agora: `FixtureRiskBureau`, semáforo fictício e rotulado para os veículos
 * de demonstração. Piloto (B12): Consultar Placa + Infosimples, chamado só
 * para carro anunciado, porque cada consulta custa (B13).
 */
export interface RiskBureau {
  /** `plate` já normalizada; null quando o bureau não conhece a placa. */
  check(plate: string): Promise<RiskReport | null>;
}
