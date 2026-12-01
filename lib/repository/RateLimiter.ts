/**
 * Limite por chave de API (spec §7: 60 por minuto, 5 mil por dia, headers
 * `RateLimit-*`). A implementação real (Upstash) entra quando a primeira
 * chave externa for emitida; até lá, só nós usamos a API e o limite por
 * organização dos triggers do livro basta.
 */
export type RateLimitDecision =
  | { allowed: true; headers: Record<string, string> }
  | { allowed: false; headers: Record<string, string>; retryAfterSeconds: number };

export interface RateLimiter {
  check(keyId: string): Promise<RateLimitDecision>;
}
