import { describe, expect, it } from "vitest";
import { needsSecondReading, readingConfidence } from "@/domain/ocrCascade";

describe("readingConfidence", () => {
  it("é a fração de variantes que viram o km escolhido", () => {
    expect(readingConfidence([[48213], [48213, 120], [], [48213]], 48213)).toBe(0.75);
  });

  it("é zero sem leitura ou sem variantes", () => {
    expect(readingConfidence([[1]], null)).toBe(0);
    expect(readingConfidence([], 48213)).toBe(0);
  });
});

describe("needsSecondReading", () => {
  it("pede segunda leitura quando o OCR não leu", () => {
    expect(needsSecondReading(null, 1)).toBe(true);
  });

  it("pede segunda leitura com confiança baixa e dispensa com confiança alta", () => {
    expect(needsSecondReading(48213, 0.25)).toBe(true);
    expect(needsSecondReading(48213, 0.75)).toBe(false);
  });
});
