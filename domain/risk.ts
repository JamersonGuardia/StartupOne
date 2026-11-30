/**
 * Semáforo de risco do veículo (spec §5, RiskBureau): o que o histórico de
 * manutenção não mostra e um bureau externo mostra. Camada pura: os tipos e a
 * regra de cor; quem consulta o bureau fica atrás da costura em lib/.
 */

export type RiskCheckKind = "auction" | "total_loss" | "theft" | "lien" | "debts";

/** `unavailable`: o bureau não respondeu sobre este item; não é "limpo". */
export type RiskCheckStatus = "clear" | "found" | "unavailable";

export interface RiskCheck {
  kind: RiskCheckKind;
  status: RiskCheckStatus;
}

export type RiskLevel = "green" | "yellow" | "red";

export interface RiskReport {
  level: RiskLevel;
  checks: RiskCheck[];
  /** Dado de demonstração: a tela precisa rotular como fictício. */
  fictitious: boolean;
}

/** Itens que, encontrados, mudam a compra: o carro não deve ser comprado às cegas. */
const SEVERE: ReadonlySet<RiskCheckKind> = new Set(["auction", "total_loss", "theft"]);

/**
 * Vermelho: leilão, perda total ou roubo encontrados. Amarelo: gravame ou
 * débito encontrados, ou algum item sem resposta (não dá para dizer verde
 * sem ter perguntado tudo). Verde: tudo consultado e limpo.
 */
export function summarizeRisk(checks: readonly RiskCheck[]): RiskLevel {
  if (checks.some((c) => c.status === "found" && SEVERE.has(c.kind))) {
    return "red";
  }
  if (checks.length === 0 || checks.some((c) => c.status !== "clear")) {
    return "yellow";
  }
  return "green";
}
