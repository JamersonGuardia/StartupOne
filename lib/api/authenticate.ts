import { createHash } from "node:crypto";
import { hasScope, parseBearer, resolveKeyMode, type ApiScope } from "@/domain/apiKey";
import { apiGateway, apiRateLimiter, type VerifiedApiKey } from "@/lib/repository";
import { buildProblem, problemResponse } from "./problem";

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export interface Authenticated {
  ok: true;
  key: VerifiedApiKey;
  keyHash: string;
  headers: Record<string, string>;
}

/**
 * Autentica a chave do header e confere o escopo. Devolve a resposta de erro
 * pronta (401/403/429) ou o contexto da chave. O modo (`live`/`test`) vem de
 * LASTRO_API_KEY_MODE: a chave do outro modo nem chega ao banco.
 */
export async function authenticate(
  request: Request,
  scope: ApiScope,
): Promise<Authenticated | { ok: false; response: Response }> {
  const mode = resolveKeyMode(process.env.LASTRO_API_KEY_MODE);
  const parsed = parseBearer(request.headers.get("authorization"), mode);
  if (!parsed.ok) {
    return { ok: false, response: problemResponse(buildProblem(401, "invalid_key")) };
  }

  const keyHash = sha256Hex(parsed.rawKey);
  const key = await apiGateway.verifyKey(keyHash);
  if (key === null) {
    return { ok: false, response: problemResponse(buildProblem(401, "invalid_key")) };
  }
  if (!hasScope(key.scopes, scope)) {
    return { ok: false, response: problemResponse(buildProblem(403, "missing_scope")) };
  }

  const limit = await apiRateLimiter.check(key.keyId);
  if (!limit.allowed) {
    const response = problemResponse(buildProblem(429, "rate_limited"), limit.headers);
    response.headers.set("retry-after", String(limit.retryAfterSeconds));
    return { ok: false, response };
  }
  return { ok: true, key, keyHash, headers: limit.headers };
}
