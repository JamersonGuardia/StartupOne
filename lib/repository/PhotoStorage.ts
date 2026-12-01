import type { PhotoLocation } from "@/domain/photoEvidence";

/**
 * Fotos do odômetro no Storage privado (spec §5.1). O caminho é sempre
 * org/vin/<sha256>.<ext>, e a policy do bucket só aceita a pasta da própria
 * organização. Composição em index.ts.
 *
 * Contrato: `verify` é a palavra final. Venha a foto pelo servidor ou direto
 * do celular (URL assinada, C7), o evento só é gravado depois de o servidor
 * baixar o objeto e conferir tamanho, tipo pelos bytes e sha256.
 */
export type StoredPhotoCheck =
  | { ok: true; location: PhotoLocation; bytes: Uint8Array }
  | { ok: false; reason: "bad_path" | "not_found" | "too_large" | "not_an_image" | "hash_mismatch" };

export interface PhotoStorage {
  /** Envio pelo servidor. Arquivo já existente com o mesmo hash é sucesso. */
  upload(location: PhotoLocation, bytes: Uint8Array): Promise<boolean>;
  /** URL assinada para o celular enviar direto ao Storage (C7). */
  createSignedUpload(location: PhotoLocation): Promise<{ path: string; token: string } | null>;
  verify(path: string): Promise<StoredPhotoCheck>;
}
