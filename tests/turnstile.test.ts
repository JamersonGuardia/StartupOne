import { afterEach, describe, expect, it, vi } from "vitest";
import { verifyTurnstileToken } from "@/lib/turnstile";

function answer(body: unknown, ok = true) {
  return vi.fn(async () => ({ ok, json: async () => body }) as Response);
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("verifyTurnstileToken", () => {
  it("deixa passar quando o Turnstile não está configurado", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "");
    expect(await verifyTurnstileToken("")).toBe(true);
  });

  it("recusa token vazio quando está configurado", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "segredo");
    expect(await verifyTurnstileToken("")).toBe(false);
  });

  it("aceita só quando a Cloudflare responde success: true", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "segredo");
    vi.stubGlobal("fetch", answer({ success: true }));
    expect(await verifyTurnstileToken("token")).toBe(true);
    vi.stubGlobal("fetch", answer({ success: false }));
    expect(await verifyTurnstileToken("token")).toBe(false);
  });

  it("falha de rede conta como desafio não resolvido", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "segredo");
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
    expect(await verifyTurnstileToken("token")).toBe(false);
  });
});
