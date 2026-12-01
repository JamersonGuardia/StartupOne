import { describe, expect, it } from "vitest";
import { nfeCheckDigit } from "@/domain/fiscalDoc";
import { OfflineFiscalDocValidator } from "@/lib/repository/OfflineFiscalDocValidator";

const NFE_BODY = "35" + "2501" + "11222333000181" + "55" + "001" + "000000123" + "1" + "12345678";
const NFE_KEY = NFE_BODY + String(nfeCheckDigit(NFE_BODY));
const validator = new OfflineFiscalDocValidator();

describe("OfflineFiscalDocValidator", () => {
  it("aceita NF-e válida, marca estrutura conferida e extrai o emitente", async () => {
    expect(await validator.validate(NFE_KEY)).toEqual({
      valid: true,
      kind: "nfe",
      key: NFE_KEY,
      status: "structure_valid",
      emitterCnpj: "11222333000181",
    });
  });

  it("aceita NFS-e de 50 dígitos sem emitente", async () => {
    const result = await validator.validate("9".repeat(50));
    expect(result).toMatchObject({ valid: true, kind: "nfse", emitterCnpj: null });
  });

  it("recusa NF-e com dígito verificador errado", async () => {
    const wrong = NFE_BODY + String((nfeCheckDigit(NFE_BODY) + 1) % 10);
    expect(await validator.validate(wrong)).toEqual({
      valid: false,
      reason: "bad_check_digit",
    });
  });

  it("recusa chave vazia", async () => {
    expect(await validator.validate("  ")).toEqual({ valid: false, reason: "empty" });
  });
});
