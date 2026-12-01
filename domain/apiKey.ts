/**
 * Regras puras da chave da API v1 (spec §7). Sem I/O: o hash e a consulta ao
 * banco ficam na borda.
 */

export type ApiKeyMode = "live" | "test";
export type ApiScope = "events:write" | "reports:read";

export type BearerParse =
  | { ok: true; rawKey: string }
  | { ok: false; reason: "missing" | "malformed" | "wrong_mode" };

// lst_<modo>_ + 32 bytes em base64url (43 caracteres, sem padding).
const KEY_PATTERN = /^lst_(live|test)_[A-Za-z0-9_-]{43}$/;

/**
 * Extrai a chave do header Authorization. Uma chave de outro modo é recusada
 * aqui: `lst_test_` nunca vale em produção, nem `lst_live_` em staging.
 */
export function parseBearer(header: string | null, mode: ApiKeyMode): BearerParse {
  if (header === null || header.trim() === "") {
    return { ok: false, reason: "missing" };
  }
  const match = /^Bearer\s+(\S+)$/.exec(header.trim());
  if (match === null) return { ok: false, reason: "malformed" };

  const rawKey = match[1];
  const parts = KEY_PATTERN.exec(rawKey);
  if (parts === null) return { ok: false, reason: "malformed" };
  if (parts[1] !== mode) return { ok: false, reason: "wrong_mode" };
  return { ok: true, rawKey };
}

export function hasScope(scopes: readonly string[], required: ApiScope): boolean {
  return scopes.includes(required);
}

/** Lê o modo do ambiente; qualquer coisa diferente de `test` é `live`. */
export function resolveKeyMode(value: string | undefined): ApiKeyMode {
  return value === "test" ? "test" : "live";
}

const IDEMPOTENCY_PATTERN = /^[A-Za-z0-9_.:-]{8,128}$/;

export function isValidIdempotencyKey(value: string | null): value is string {
  return value !== null && IDEMPOTENCY_PATTERN.test(value);
}
