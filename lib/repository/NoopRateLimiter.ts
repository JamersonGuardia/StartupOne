import type { RateLimitDecision, RateLimiter } from "./RateLimiter";

/** Não limita nada. Trocar pelo Upstash em index.ts quando houver parceiro. */
export class NoopRateLimiter implements RateLimiter {
  async check(): Promise<RateLimitDecision> {
    return { allowed: true, headers: {} };
  }
}
