import { describe, expect, it } from "vitest";
import nextConfig from "@/next.config";

async function headerValues(): Promise<Map<string, string>> {
  const rules = (await nextConfig.headers?.()) ?? [];
  const global = rules.find((rule) => rule.source === "/:path*");
  return new Map(
    (global?.headers ?? []).map((h) => [h.key.toLowerCase(), h.value]),
  );
}

describe("headers de segurança (next.config.ts)", () => {
  it("valem para todas as rotas", async () => {
    expect((await headerValues()).size).toBeGreaterThan(0);
  });

  it("impedem sniffing de tipo, iframe e vazamento de referrer", async () => {
    const headers = await headerValues();
    expect(headers.get("x-content-type-options")).toBe("nosniff");
    expect(headers.get("x-frame-options")).toBe("DENY");
    expect(headers.get("referrer-policy")).toBe(
      "strict-origin-when-cross-origin",
    );
  });
});
