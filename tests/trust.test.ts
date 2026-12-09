import { describe, expect, it } from "vitest";
import { compareTrust, trustLevel, type TrustInput } from "@/domain/trust";

/** Evento de oficina independente pelo app, com nota válida e foto que bate. */
function input(overrides: Partial<TrustInput> = {}): TrustInput {
  return {
    attestor: "independent_workshop",
    sourceChannel: "app",
    fiscalDocKind: "nfe",
    fiscalDocStatus: "structure_valid",
    hasPhoto: true,
    photoReading: "match",
    ...overrides,
  };
}

const NO_EVIDENCE = {
  fiscalDocKind: "none",
  fiscalDocStatus: "not_provided",
  hasPhoto: false,
  photoReading: undefined,
} as const;

describe("trustLevel: official", () => {
  it("exportação do RENAVE é oficial, mesmo sem foto nem nota", () => {
    expect(
      trustLevel(input({ attestor: "reseller", sourceChannel: "renave_export", ...NO_EVIDENCE })),
    ).toBe("official");
  });

  it.each(["registry", "inspection"] as const)("atestador %s é oficial", (attestor) => {
    expect(trustLevel(input({ attestor, sourceChannel: "seed", ...NO_EVIDENCE }))).toBe(
      "official",
    );
  });
});

describe("trustLevel: high", () => {
  it.each(["dealership", "authorized_service"] as const)(
    "%s com nota válida e foto que bate",
    (attestor) => {
      expect(trustLevel(input({ attestor }))).toBe("high");
    },
  );

  it("nota confirmada online também vale", () => {
    expect(trustLevel(input({ attestor: "dealership", fiscalDocStatus: "confirmed" }))).toBe(
      "high",
    );
  });
});

describe("trustLevel: medium", () => {
  it.each(["independent_workshop", "reseller"] as const)(
    "%s com foto e nota válida",
    (attestor) => {
      expect(trustLevel(input({ attestor }))).toBe("medium");
      expect(trustLevel(input({ attestor, fiscalDocKind: "nfse", fiscalDocStatus: "confirmed" }))).toBe(
        "medium",
      );
    },
  );

  it("oficina independente com foto ilegível ainda é média", () => {
    expect(trustLevel(input({ photoReading: "unreadable" }))).toBe("medium");
  });

  it("concessionária com foto que não foi conferida cai para média", () => {
    expect(trustLevel(input({ attestor: "dealership", photoReading: "unreadable" }))).toBe(
      "medium",
    );
    expect(trustLevel(input({ attestor: "dealership", photoReading: undefined }))).toBe("medium");
  });

  it("concessionária com nota informada mas não conferida cai para média", () => {
    expect(
      trustLevel(input({ attestor: "authorized_service", fiscalDocStatus: "not_provided" })),
    ).toBe("medium");
  });
});

describe("trustLevel: low", () => {
  it("evento do dono é baixo, mesmo com toda a evidência", () => {
    expect(trustLevel(input({ attestor: "owner" }))).toBe("low");
  });

  it("sem foto é baixo", () => {
    expect(trustLevel(input({ attestor: "dealership", hasPhoto: false }))).toBe("low");
    expect(trustLevel(input({ sourceChannel: "api", hasPhoto: false }))).toBe("low");
  });

  it("sem documento fiscal é baixo", () => {
    expect(
      trustLevel(input({ attestor: "dealership", fiscalDocKind: "none", fiscalDocStatus: "not_provided" })),
    ).toBe("low");
  });

  it("foto que não bate com o km é baixo", () => {
    expect(trustLevel(input({ attestor: "dealership", photoReading: "mismatch" }))).toBe("low");
  });

  it.each(["cancelled", "not_found"] as const)("nota %s é baixo", (fiscalDocStatus) => {
    expect(trustLevel(input({ attestor: "dealership", fiscalDocStatus }))).toBe("low");
  });

  it("oficina com nota informada mas não conferida é baixo", () => {
    expect(trustLevel(input({ fiscalDocStatus: "not_provided" }))).toBe("low");
  });

  it("histórico importado sem evidência é baixo", () => {
    expect(trustLevel(input({ sourceChannel: "seed", ...NO_EVIDENCE }))).toBe("low");
  });
});

describe("compareTrust", () => {
  it("ordena do mais fraco ao mais forte", () => {
    expect(compareTrust("official", "high")).toBeGreaterThan(0);
    expect(compareTrust("high", "medium")).toBeGreaterThan(0);
    expect(compareTrust("medium", "low")).toBeGreaterThan(0);
    expect(compareTrust("low", "official")).toBeLessThan(0);
    expect(compareTrust("medium", "medium")).toBe(0);
  });
});
