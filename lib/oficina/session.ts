import type { AttestorType } from "@/domain/types";
import {
  createSupabaseServerClient,
  isSupabaseConfigured,
} from "@/lib/supabase/server";

/**
 * Quem está logado e em nome de qual organização, lido SEMPRE do servidor
 * (spec §6). A organização vem da membership de auth.uid(), nunca de um campo
 * de formulário; a RLS confere tudo de novo no banco.
 */
export interface MemberOrganization {
  id: string;
  kind: "workshop" | "dealer" | "inspector" | "platform";
  attestorType: AttestorType | null;
  displayName: string;
  cnpj: string | null;
  role: "owner" | "member" | "admin";
}

export interface AuthenticatedMember {
  userId: string;
  email: string;
  /** `aal2` só depois do segundo fator: é o que a RLS exige para gravar. */
  assurance: "aal1" | "aal2";
  organization: MemberOrganization;
}

interface OrganizationRow {
  id: string;
  kind: MemberOrganization["kind"];
  attestor_type: AttestorType | null;
  display_name: string;
  cnpj: string | null;
  status: string;
  role: MemberOrganization["role"];
}

/**
 * Devolve null sem Supabase, sem sessão ou sem organização ativa. Quem tem
 * mais de uma organização atua pela primeira ativa; a troca entre elas entra
 * com o painel de membros (A12).
 */
export async function getAuthenticatedMember(): Promise<AuthenticatedMember | null> {
  if (!isSupabaseConfigured()) {
    return null;
  }
  const supabase = await createSupabaseServerClient();

  // getUser() valida o token no servidor de auth; getSession() confiaria no
  // cookie sem verificar assinatura.
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user === null) {
    return null;
  }

  const { data: orgs } = await supabase.rpc("my_organizations");
  const active = ((orgs ?? []) as OrganizationRow[]).find(
    (org) => org.status === "active",
  );
  if (active === undefined) {
    return null;
  }

  const { data: level } =
    await supabase.auth.mfa.getAuthenticatorAssuranceLevel();

  return {
    userId: user.id,
    email: user.email ?? "",
    assurance: level?.currentLevel === "aal2" ? "aal2" : "aal1",
    organization: {
      id: active.id,
      kind: active.kind,
      attestorType: active.attestor_type,
      displayName: active.display_name,
      cnpj: active.cnpj,
      role: active.role,
    },
  };
}
