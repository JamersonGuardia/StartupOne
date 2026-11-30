import { summarizeRisk, type RiskCheck, type RiskCheckKind } from "@/domain/risk";
import type { RiskReport } from "@/domain/risk";
import type { RiskBureau } from "./RiskBureau";

const KINDS: readonly RiskCheckKind[] = ["auction", "total_loss", "theft", "lien", "debts"];

/**
 * Achados fictícios dos veículos de demonstração. O carro da fraude de km
 * também passou por leilão; o carro rico tem gravame de financiamento.
 * Placa fora desta lista: o bureau não a conhece.
 */
const FINDINGS: Record<string, readonly RiskCheckKind[]> = {
  BRA0S17: [],
  ABC1234: ["lien"],
  XYZ9A87: ["auction"],
};

export class FixtureRiskBureau implements RiskBureau {
  async check(plate: string): Promise<RiskReport | null> {
    const found = FINDINGS[plate];
    if (found === undefined) {
      return null;
    }
    const checks: RiskCheck[] = KINDS.map((kind) => ({
      kind,
      status: found.includes(kind) ? "found" : "clear",
    }));
    return { level: summarizeRisk(checks), checks, fictitious: true };
  }
}
