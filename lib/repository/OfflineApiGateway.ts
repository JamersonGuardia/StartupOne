import type { RpcInsertResult } from "@/lib/api/schemas";
import type { ApiGateway, VerifiedApiKey } from "./ApiGateway";

/** Sem banco configurado não há chave válida: toda chamada recebe 401. */
export class OfflineApiGateway implements ApiGateway {
  async verifyKey(): Promise<VerifiedApiKey | null> {
    return null;
  }

  async insertEvent(): Promise<RpcInsertResult> {
    return { status: 401, reason: "invalid_key" };
  }
}
