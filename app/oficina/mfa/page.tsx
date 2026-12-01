import { redirect } from "next/navigation";
import { MfaCodeForm } from "@/components/oficina/MfaCodeForm";
import { MfaEnroll } from "@/components/oficina/MfaEnroll";
import { requireMember } from "@/lib/oficina/guard";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata = { title: "Segundo fator — Lastro" };

/**
 * O livro só aceita gravação com sessão `aal2` (RLS, spec §6). Quem ainda não
 * tem o aplicativo autenticador ativa aqui; quem já tem digita o código.
 */
export default async function MfaPage() {
  const member = await requireMember();
  if (member.assurance === "aal2") {
    redirect("/oficina/registrar");
  }

  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.mfa.listFactors();
  const verified = (data?.totp ?? []).find((factor) => factor.status === "verified");

  return (
    <div className="mx-auto max-w-md">
      <h1 className="text-2xl font-bold tracking-tight text-slate-950">
        Confirme que é você
      </h1>
      <p className="mt-2 text-sm text-slate-600">
        Para registrar em nome de {member.organization.displayName}, o Lastro
        pede um segundo fator: o código de um aplicativo autenticador no seu
        celular.
      </p>
      <div className="card mt-6 p-6">
        {verified === undefined ? (
          <MfaEnroll />
        ) : (
          <MfaCodeForm factorId={verified.id} />
        )}
      </div>
    </div>
  );
}
