import { redirect } from "next/navigation";
import { getAuthenticatedMember, type AuthenticatedMember } from "./session";

/**
 * Porta de entrada das páginas e actions da área da organização. Sem sessão,
 * vai para o login; com sessão mas sem o segundo fator, vai para o MFA. A
 * RLS repete a regra no banco: isto só poupa a pessoa de um erro tardio.
 */
export async function requireMember(): Promise<AuthenticatedMember> {
  const member = await getAuthenticatedMember();
  if (member === null) {
    redirect("/oficina/login");
  }
  return member;
}

/** Membro com MFA verificado, de uma organização que atesta eventos. */
export async function requireWriter(): Promise<AuthenticatedMember> {
  const member = await requireMember();
  if (member.assurance !== "aal2") {
    redirect("/oficina/mfa");
  }
  if (member.organization.attestorType === null) {
    redirect("/");
  }
  return member;
}

/**
 * Admin da organização `platform`, com MFA. Os demais voltam para a home; as
 * RPCs de métricas repetem a checagem no banco.
 */
export async function requirePlatformAdmin(): Promise<AuthenticatedMember> {
  const member = await getAuthenticatedMember();
  if (
    member === null ||
    member.assurance !== "aal2" ||
    member.organization.kind !== "platform" ||
    member.organization.role !== "admin"
  ) {
    redirect("/");
  }
  return member;
}
