import type { RenaveParseResult } from "@/domain/renave";

/**
 * Costura da importação RENAVE da revenda. Hoje: o formato canônico Lastro
 * (CSV). Amanhã (C15): um adaptador para o integrador real da revenda.
 * Não grava nada; devolve o resultado do domínio e o `evidenceHash` (sha256
 * hex dos bytes brutos), exigido como `evidence_hash` em `renave_export`.
 */
export type RenaveImportResult = RenaveParseResult & { evidenceHash: string };

export interface RenaveImporter {
  parse(raw: Uint8Array | string): RenaveImportResult;
}
