// Headers de segurança montados de forma pura, para o next.config.ts e os testes.
// CSP estática sem nonce, conforme o guia do Next ("Without Nonces"): o Next
// injeta scripts inline, por isso script-src precisa de 'unsafe-inline'.

export type CabecalhoHttp = { key: string; value: string };

export type OpcoesCabecalhos = {
  producao: boolean;
  supabaseUrl?: string;
};

/** Origem do Cloudflare Turnstile (login da oficina): script, iframe e chamadas. */
export const ORIGEM_TURNSTILE = "https://challenges.cloudflare.com";

/** Em dev, o @vercel/analytics carrega o script de depuração desta origem. */
const ORIGEM_ANALYTICS_DEV = "https://va.vercel-scripts.com";

/** Devolve a origem (esquema + host) de uma URL, ou undefined se inválida. */
export function origemDe(url: string | undefined): string | undefined {
  if (url === undefined || url.trim() === "") return undefined;
  try {
    const { protocol, origin } = new URL(url);
    return protocol === "https:" || protocol === "http:" ? origin : undefined;
  } catch {
    return undefined;
  }
}

export function montarCsp({ producao, supabaseUrl }: OpcoesCabecalhos): string {
  const supabase = origemDe(supabaseUrl);
  const scriptSrc = ["'self'", "'unsafe-inline'", ORIGEM_TURNSTILE];
  if (!producao) scriptSrc.push("'unsafe-eval'", ORIGEM_ANALYTICS_DEV);
  const connectSrc = ["'self'", ORIGEM_TURNSTILE];
  if (supabase) connectSrc.push(supabase);

  const diretivas = [
    "default-src 'self'",
    `script-src ${scriptSrc.join(" ")}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src ${connectSrc.join(" ")}`,
    `frame-src ${ORIGEM_TURNSTILE}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ];
  if (producao) diretivas.push("upgrade-insecure-requests");
  return diretivas.join("; ");
}

/** Câmera só na própria origem (foto do odômetro); o resto desligado. */
export const PERMISSIONS_POLICY =
  "camera=(self), microphone=(), geolocation=(), payment=()";

export const HSTS = "max-age=63072000; includeSubDomains; preload";

export function montarCabecalhosSeguranca(
  opcoes: OpcoesCabecalhos,
): CabecalhoHttp[] {
  const cabecalhos: CabecalhoHttp[] = [
    { key: "Content-Security-Policy", value: montarCsp(opcoes) },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Permissions-Policy", value: PERMISSIONS_POLICY },
  ];
  if (opcoes.producao) {
    cabecalhos.push({ key: "Strict-Transport-Security", value: HSTS });
  }
  return cabecalhos;
}
