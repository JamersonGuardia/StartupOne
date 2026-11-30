"use client";

import Script from "next/script";

interface TurnstileWidgetProps {
  siteKey: string;
}

/**
 * Desafio anti-robô da Cloudflare. O widget grava o token no campo
 * `cf-turnstile-response` do formulário; quem confere é o servidor
 * (lib/turnstile.ts).
 */
export function TurnstileWidget({ siteKey }: TurnstileWidgetProps) {
  return (
    <>
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js"
        strategy="afterInteractive"
        async
        defer
      />
      <div className="cf-turnstile" data-sitekey={siteKey} data-language="pt-br" />
    </>
  );
}
