"use server";

import type { PhotoExtension } from "@/domain/photoEvidence";
import { requireWriter } from "@/lib/oficina/guard";
import { createPhotoStorage } from "@/lib/repository";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type SignedPhotoUpload =
  | { ok: true; path: string; token: string }
  | { ok: false };

const EXTENSIONS: ReadonlySet<string> = new Set(["jpg", "png", "webp"]);

/**
 * URL assinada para o celular enviar a foto direto ao Storage (spec §5.1,
 * usada pelo app de 30 s, C6/C7). Re-autoriza a cada chamada: membro com MFA
 * e pasta da própria organização. O registro só aceita a foto depois de o
 * servidor conferir o objeto guardado (PhotoStorage.verify).
 */
export async function requestPhotoUploadAction(
  vin: string,
  hash: string,
  extension: string,
): Promise<SignedPhotoUpload> {
  const { organization } = await requireWriter();
  if (!EXTENSIONS.has(extension)) {
    return { ok: false };
  }
  const supabase = await createSupabaseServerClient();
  const signed = await createPhotoStorage(supabase).createSignedUpload({
    orgId: organization.id,
    vin,
    hash,
    extension: extension as PhotoExtension,
  });
  return signed === null ? { ok: false } : { ok: true, ...signed };
}
