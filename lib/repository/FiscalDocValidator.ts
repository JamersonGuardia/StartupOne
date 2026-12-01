import type { FiscalDocKind } from "@/domain/fiscalDoc";

/**
 * Conferência do documento fiscal do serviço (spec §5). A tela fala com esta
 * interface; qual implementação está ativa é decidido em index.ts.
 *
 * Agora: `OfflineFiscalDocValidator`, estrutura e dígito verificador. Prova
 * que a chave é bem-formada, não que a nota existe.
 * Piloto (C13): consulta online (ConsultarNFe ou e-CNPJ para NF-e, consulta
 * pública nacional para NFS-e), que pode devolver `confirmed`, `cancelled`
 * ou `not_found`.
 */
export type FiscalDocStatus =
  | "structure_valid"
  | "confirmed"
  | "cancelled"
  | "not_found";

export type FiscalDocValidation =
  | {
      valid: true;
      kind: FiscalDocKind;
      key: string;
      status: FiscalDocStatus;
      /** CNPJ do emitente embutido na NF-e; a NFS-e não o traz. */
      emitterCnpj: string | null;
    }
  | { valid: false; reason: "empty" | "wrong_length" | "bad_check_digit" };

export interface FiscalDocValidator {
  validate(rawKey: string): Promise<FiscalDocValidation>;
}
