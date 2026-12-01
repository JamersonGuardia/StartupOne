import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { renaveImporter } from "@/lib/repository";

const CSV =
  "\uFEFFplaca,chassi,tipo,km,data_medicao\r\nABC1D23,9BWZZZ377VT004251,entrada,45200,2026-11-20T14:30:00-03:00\r\n";

function sha256(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

describe("renaveImporter (formato canônico)", () => {
  it("devolve entradas e o hash dos bytes brutos", () => {
    const bytes = new TextEncoder().encode(CSV);
    const r = renaveImporter.parse(bytes);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.entries[0].type).toBe("stock_entry");
    expect(r.evidenceHash).toBe(sha256(bytes));
    expect(r.evidenceHash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("texto e bytes equivalentes geram o mesmo hash", () => {
    const bytes = new TextEncoder().encode(CSV);
    expect(renaveImporter.parse(CSV).evidenceHash).toBe(sha256(bytes));
  });

  it("hash conhecido de arquivo vazio e rejeição", () => {
    const r = renaveImporter.parse(new Uint8Array());
    expect(r.ok).toBe(false);
    expect(r.evidenceHash).toBe(
      "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    );
  });
});
