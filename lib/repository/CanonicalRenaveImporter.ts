import { createHash } from "node:crypto";
import { parseRenaveCsv } from "@/domain/renave";
import type { RenaveImporter, RenaveImportResult } from "./RenaveImporter";

/** Implementação do formato canônico Lastro (`placa,chassi,tipo,km,data_medicao`). */
export class CanonicalRenaveImporter implements RenaveImporter {
  parse(raw: Uint8Array | string): RenaveImportResult {
    const bytes =
      typeof raw === "string" ? new TextEncoder().encode(raw) : raw;
    const evidenceHash = createHash("sha256").update(bytes).digest("hex");
    const text = new TextDecoder("utf-8").decode(bytes);
    return { ...parseRenaveCsv(text), evidenceHash };
  }
}
