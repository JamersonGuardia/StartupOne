import { checkFiscalDocKey, nfeEmitterCnpj } from "@/domain/fiscalDoc";
import type {
  FiscalDocValidation,
  FiscalDocValidator,
} from "./FiscalDocValidator";

/** Validação sem rede: as regras puras de domain/fiscalDoc.ts. */
export class OfflineFiscalDocValidator implements FiscalDocValidator {
  async validate(rawKey: string): Promise<FiscalDocValidation> {
    const check = checkFiscalDocKey(rawKey);
    if (!check.valid) {
      return check;
    }
    return {
      valid: true,
      kind: check.kind,
      key: check.key,
      status: "structure_valid",
      emitterCnpj: nfeEmitterCnpj(check.key),
    };
  }
}
