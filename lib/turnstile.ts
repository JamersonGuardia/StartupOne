/**
 * Cloudflare Turnstile no servidor (spec §6): confere o token que o widget
 * deixou no formulário. A checagem vale só aqui; o widget sozinho não protege.
 *
 * Ligado quando TURNSTILE_SECRET_KEY existe. Sem a chave (desenvolvimento,
 * ou antes de a conta ser criada) o login segue sem o desafio.
 */

const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const TIMEOUT_MS = 5_000;

export function turnstileSiteKey(): string | null {
  const key = process.env.TURNSTILE_SITE_KEY;
  return key === undefined || key === "" ? null : key;
}

function turnstileSecret(): string | null {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  return secret === undefined || secret === "" ? null : secret;
}

export function isTurnstileEnabled(): boolean {
  return turnstileSecret() !== null;
}

/** true quando o desafio está desligado ou o token foi aceito. */
export async function verifyTurnstileToken(token: string): Promise<boolean> {
  const secret = turnstileSecret();
  if (secret === null) {
    return true;
  }
  if (token === "" || token.length > 2048) {
    return false;
  }

  try {
    const response = await fetch(VERIFY_URL, {
      method: "POST",
      body: new URLSearchParams({ secret, response: token }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) {
      return false;
    }
    const result: unknown = await response.json();
    return (
      typeof result === "object" &&
      result !== null &&
      "success" in result &&
      result.success === true
    );
  } catch {
    // Falha de rede conta como desafio não resolvido: na dúvida, não entra.
    return false;
  }
}
