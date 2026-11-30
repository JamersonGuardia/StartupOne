"use server";

import { redirect } from "next/navigation";
import { requireMember } from "@/lib/oficina/guard";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type EnrollResult =
  | { ok: true; factorId: string; qrCode: string; secret: string }
  | { ok: false; error: string };

export interface VerifyState {
  error: string | null;
}

const CODE = /^\d{6}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Começa o cadastro do aplicativo autenticador. Fatores TOTP deixados pela
 * metade (não verificados) são removidos antes, para não acumular.
 */
export async function enrollTotpAction(): Promise<EnrollResult> {
  await requireMember();
  const supabase = await createSupabaseServerClient();

  const { data: factors } = await supabase.auth.mfa.listFactors();
  for (const factor of factors?.all ?? []) {
    if (factor.factor_type === "totp" && factor.status !== "verified") {
      await supabase.auth.mfa.unenroll({ factorId: factor.id });
    }
  }

  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    friendlyName: "Lastro",
  });
  if (error !== null || data === null || data.type !== "totp") {
    return { ok: false, error: "Não foi possível iniciar a ativação. Tente de novo." };
  }
  return {
    ok: true,
    factorId: data.id,
    qrCode: data.totp.qr_code,
    secret: data.totp.secret,
  };
}

/**
 * Confere o código de 6 dígitos e eleva a sessão para `aal2`. O fator é
 * verificado com a sessão do próprio usuário: o factorId de outra pessoa é
 * recusado pelo Supabase Auth.
 */
export async function verifyTotpAction(
  _prev: VerifyState,
  formData: FormData,
): Promise<VerifyState> {
  await requireMember();
  const factorId = String(formData.get("factorId") ?? "");
  const code = String(formData.get("code") ?? "").replace(/\s/g, "");
  if (!UUID.test(factorId) || !CODE.test(code)) {
    return { error: "Digite os 6 números que aparecem no aplicativo." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
  if (error !== null) {
    return {
      error: "Código incorreto ou expirado. Confira o relógio do celular e tente de novo.",
    };
  }
  redirect("/oficina/registrar");
}
