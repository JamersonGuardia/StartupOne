import { describe, expect, it } from "vitest";
import { summarizeRisk, type RiskCheck, type RiskCheckKind } from "@/domain/risk";

const KINDS: RiskCheckKind[] = ["auction", "total_loss", "theft", "lien", "debts"];
const allClear = (): RiskCheck[] => KINDS.map((kind) => ({ kind, status: "clear" }));
const withStatus = (kind: RiskCheckKind, status: RiskCheck["status"]) =>
  allClear().map((c) => (c.kind === kind ? { kind, status } : c));

describe("summarizeRisk", () => {
  it("é verde quando tudo foi consultado e está limpo", () => {
    expect(summarizeRisk(allClear())).toBe("green");
  });

  it.each(["auction", "total_loss", "theft"] as const)(
    "é vermelho quando encontra %s",
    (kind) => {
      expect(summarizeRisk(withStatus(kind, "found"))).toBe("red");
    },
  );

  it.each(["lien", "debts"] as const)("é amarelo quando encontra %s", (kind) => {
    expect(summarizeRisk(withStatus(kind, "found"))).toBe("yellow");
  });

  it("não diz verde quando algum item ficou sem resposta", () => {
    expect(summarizeRisk(withStatus("theft", "unavailable"))).toBe("yellow");
  });

  it("não diz verde sem nenhuma consulta", () => {
    expect(summarizeRisk([])).toBe("yellow");
  });

  it("vermelho vence item sem resposta", () => {
    const checks = withStatus("auction", "found").map((c) =>
      c.kind === "debts" ? { ...c, status: "unavailable" as const } : c,
    );
    expect(summarizeRisk(checks)).toBe("red");
  });
});
