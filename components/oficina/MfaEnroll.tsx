"use client";

import { useState, useTransition } from "react";
import { enrollTotpAction, type EnrollResult } from "@/app/oficina/mfa/actions";
import { MfaCodeForm } from "./MfaCodeForm";

/**
 * Primeira ativação do segundo fator: mostra o QR para o aplicativo
 * autenticador (Google Authenticator, Microsoft Authenticator, Authy) e, em
 * seguida, pede o primeiro código para confirmar.
 */
export function MfaEnroll() {
  const [result, setResult] = useState<EnrollResult | null>(null);
  const [pending, startTransition] = useTransition();

  if (result === null || !result.ok) {
    return (
      <div className="space-y-4">
        {result !== null && !result.ok && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
            {result.error}
          </p>
        )}
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            startTransition(async () => setResult(await enrollTotpAction()))
          }
          className="h-11 w-full rounded-lg bg-emerald-600 font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
        >
          {pending ? "Preparando…" : "Ativar o aplicativo autenticador"}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-700">
        <li>Abra o aplicativo autenticador no celular.</li>
        <li>Escaneie o QR abaixo ou digite a chave.</li>
        <li>Digite o código de 6 números que aparecer.</li>
      </ol>
      {/* QR em data URI gerado pelo Supabase Auth: não passa pelo otimizador. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={result.qrCode}
        alt="QR para cadastrar o Lastro no aplicativo autenticador"
        width={192}
        height={192}
        className="mx-auto rounded-lg border border-slate-200 bg-white p-2"
      />
      <p className="break-all text-center font-mono text-xs text-slate-600">
        {result.secret}
      </p>
      <MfaCodeForm factorId={result.factorId} />
    </div>
  );
}
