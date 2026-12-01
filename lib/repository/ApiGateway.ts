import type { ApiScope } from "@/domain/apiKey";
import type { JsonValue } from "@/domain/canonicalJson";
import type { RpcInsertResult } from "@/lib/api/schemas";

/**
 * Ponte da API v1 com o banco (spec §7). Recebe só o sha256 da chave; quem
 * confere revogação, validade, escopo e organização é o banco, nas RPCs
 * `verify_api_key` e `api_insert_event`.
 */
export interface VerifiedApiKey {
  keyId: string;
  orgId: string;
  scopes: ApiScope[];
}

export interface ApiGateway {
  verifyKey(keyHash: string): Promise<VerifiedApiKey | null>;
  insertEvent(input: {
    keyHash: string;
    idempotencyKey: string;
    requestHash: string;
    event: { [key: string]: JsonValue };
  }): Promise<RpcInsertResult>;
}
