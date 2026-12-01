import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { rpcInsertResultSchema, type RpcInsertResult } from "@/lib/api/schemas";
import type { ApiGateway, VerifiedApiKey } from "./ApiGateway";

const verifyRowSchema = z.array(
  z.object({
    key_id: z.uuid(),
    org_id: z.uuid(),
    scopes: z.array(z.enum(["events:write", "reports:read"])),
  }),
);

/**
 * Chave PUBLICÁVEL e nenhuma sessão: a API é anônima para o banco, e só as
 * RPCs security definer, que conferem a chave, conseguem gravar.
 */
export class SupabaseApiGateway implements ApiGateway {
  private readonly client: SupabaseClient;

  constructor(url: string, anonKey: string) {
    this.client = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }

  async verifyKey(keyHash: string): Promise<VerifiedApiKey | null> {
    const { data, error } = await this.client.rpc("verify_api_key", {
      p_key_hash: keyHash,
    });
    if (error !== null) throw new Error("falha ao verificar a chave");
    const rows = verifyRowSchema.parse(data);
    const row = rows[0];
    if (row === undefined) return null;
    return { keyId: row.key_id, orgId: row.org_id, scopes: row.scopes };
  }

  async insertEvent(input: Parameters<ApiGateway["insertEvent"]>[0]): Promise<RpcInsertResult> {
    const { data, error } = await this.client.rpc("api_insert_event", {
      p_key_hash: input.keyHash,
      p_idempotency_key: input.idempotencyKey,
      p_request_hash: input.requestHash,
      p_event: input.event,
    });
    if (error !== null) throw new Error("falha ao gravar o evento");
    return rpcInsertResultSchema.parse(data);
  }
}
