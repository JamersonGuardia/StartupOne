import { redirect } from "next/navigation";
import { LoginForm } from "@/components/oficina/LoginForm";
import { getAuthenticatedMember } from "@/lib/oficina/session";
import { isSupabaseConfigured } from "@/lib/supabase/server";
import { turnstileSiteKey } from "@/lib/turnstile";

export const metadata = { title: "Entrar — Lastro para oficinas" };

export default async function LoginPage() {
  const member = await getAuthenticatedMember();
  if (member !== null) {
    redirect(member.assurance === "aal2" ? "/oficina/registrar" : "/oficina/mfa");
  }

  return (
    <div className="mx-auto max-w-md">
      <h1 className="text-2xl font-bold tracking-tight text-slate-950">
        Área da organização
      </h1>
      <p className="mt-2 text-sm text-slate-600">
        Registre um serviço no histórico do veículo. O registro é permanente:
        não pode ser editado nem removido depois.
      </p>
      {isSupabaseConfigured() ? (
        <>
          <div className="card mt-6 p-6">
            <LoginForm turnstileSiteKey={turnstileSiteKey()} />
          </div>
          <p className="mt-4 text-xs text-slate-500">
            O acesso é só por convite e exige um segundo fator (aplicativo
            autenticador) para registrar.
          </p>
        </>
      ) : (
        <div className="card mt-6 border-amber-200 p-6 text-sm text-amber-900">
          <p className="font-semibold">Área da oficina indisponível</p>
          <p className="mt-1">
            Esta instância está rodando com os dados de exemplo locais, sem
            banco configurado. A consulta pública funciona normalmente; o
            registro de serviços exige as variáveis do Supabase (ver
            <span className="font-mono"> .env.example</span>).
          </p>
        </div>
      )}
    </div>
  );
}
