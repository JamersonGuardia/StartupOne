import { describe, expect, it } from "vitest";
import {
  montarCabecalhosSeguranca,
  montarCsp,
  origemDe,
} from "../lib/securityHeaders";

function diretiva(csp: string, nome: string): string | undefined {
  return csp
    .split("; ")
    .find((d) => d === nome || d.startsWith(`${nome} `));
}

function valor(producao: boolean, chave: string, supabaseUrl?: string) {
  return montarCabecalhosSeguranca({ producao, supabaseUrl }).find(
    (c) => c.key === chave,
  )?.value;
}

describe("CSP", () => {
  it("tem as diretivas base", () => {
    const csp = montarCsp({ producao: true });
    expect(diretiva(csp, "default-src")).toBe("default-src 'self'");
    expect(diretiva(csp, "style-src")).toBe("style-src 'self' 'unsafe-inline'");
    expect(diretiva(csp, "img-src")).toBe("img-src 'self' data: blob:");
    expect(diretiva(csp, "font-src")).toBe("font-src 'self'");
    expect(diretiva(csp, "object-src")).toBe("object-src 'none'");
    expect(diretiva(csp, "base-uri")).toBe("base-uri 'self'");
    expect(diretiva(csp, "form-action")).toBe("form-action 'self'");
    expect(diretiva(csp, "frame-ancestors")).toBe("frame-ancestors 'none'");
  });

  it("só permite unsafe-eval fora de produção", () => {
    expect(diretiva(montarCsp({ producao: true }), "script-src")).not.toContain(
      "unsafe-eval",
    );
    expect(diretiva(montarCsp({ producao: false }), "script-src")).toContain(
      "'unsafe-eval'",
    );
  });

  it("upgrade-insecure-requests só em produção", () => {
    expect(montarCsp({ producao: true })).toContain("upgrade-insecure-requests");
    expect(montarCsp({ producao: false })).not.toContain(
      "upgrade-insecure-requests",
    );
  });

  it("libera o Cloudflare Turnstile em script, frame e connect", () => {
    const csp = montarCsp({ producao: true });
    const turnstile = "https://challenges.cloudflare.com";
    expect(diretiva(csp, "script-src")).toContain(turnstile);
    expect(diretiva(csp, "frame-src")).toBe(`frame-src ${turnstile}`);
    expect(diretiva(csp, "connect-src")).toContain(turnstile);
    expect(diretiva(csp, "frame-ancestors")).toBe("frame-ancestors 'none'");
  });

  it("inclui a origem do Supabase no connect-src quando definida", () => {
    const csp = montarCsp({
      producao: true,
      supabaseUrl: "https://abc.supabase.co/rest/v1",
    });
    expect(diretiva(csp, "connect-src")).toContain("https://abc.supabase.co");
    expect(diretiva(csp, "connect-src")).not.toContain("/rest/v1");
  });

  it("ignora Supabase vazio ou inválido", () => {
    for (const url of [undefined, "", "nada", "javascript:alert(1)"]) {
      expect(diretiva(montarCsp({ producao: true, supabaseUrl: url }), "connect-src"))
        .toBe("connect-src 'self' https://challenges.cloudflare.com");
    }
    expect(origemDe("http://localhost:54321")).toBe("http://localhost:54321");
  });
});

describe("cabeçalhos", () => {
  it("HSTS só em produção", () => {
    expect(valor(true, "Strict-Transport-Security")).toBe(
      "max-age=63072000; includeSubDomains; preload",
    );
    expect(valor(false, "Strict-Transport-Security")).toBeUndefined();
  });

  it("mantém os headers existentes", () => {
    expect(valor(true, "X-Content-Type-Options")).toBe("nosniff");
    expect(valor(true, "Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(valor(true, "X-Frame-Options")).toBe("DENY");
  });

  it("Permissions-Policy libera câmera só na origem", () => {
    expect(valor(true, "Permissions-Policy")).toBe(
      "camera=(self), microphone=(), geolocation=(), payment=()",
    );
  });
});
