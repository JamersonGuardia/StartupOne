"use client";

import { useActionState } from "react";
import { verifyTotpAction, type VerifyState } from "@/app/oficina/mfa/actions";

const INITIAL: VerifyState = { error: null };

interface MfaCodeFormProps {
  factorId: string;
}

/** Código de 6 dígitos do aplicativo autenticador. */
export function MfaCodeForm({ factorId }: MfaCodeFormProps) {
  const [state, formAction, pending] = useActionState(verifyTotpAction, INITIAL);

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="factorId" value={factorId} />
      <div>
        <label htmlFor="code" className="mb-1 block text-sm font-medium text-slate-700">
          Código do aplicativo
        </label>
        <input
          id="code"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          required
          className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-center font-mono text-lg tracking-[0.4em] text-slate-900 shadow-sm focus:border-emerald-600 focus:outline-none focus:ring-4 focus:ring-emerald-600/15"
        />
      </div>
      {state.error !== null && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
          {state.error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="h-11 w-full rounded-lg bg-emerald-600 font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
      >
        {pending ? "Conferindo…" : "Confirmar"}
      </button>
    </form>
  );
}
