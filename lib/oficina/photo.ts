import { createHash } from "node:crypto";
import {
  detectImageType,
  MAX_PHOTO_BYTES,
  type PhotoExtension,
} from "@/domain/photoEvidence";

/**
 * Validação e hash da foto do odômetro. Tudo no SERVIDOR: validação no
 * cliente é conveniência, nunca segurança.
 *
 * O bucket é privado — a foto pode capturar interior do veículo, pessoas ou
 * local. O que vai ao relatório público é apenas o hash, que prova que a
 * evidência existe e não foi trocada depois.
 */

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;


export type PhotoRejection =
  | "missing"
  | "too_large"
  | "unsupported_type"
  | "not_an_image";

export type PhotoResult =
  | { ok: true; bytes: Uint8Array; hash: string; extension: PhotoExtension }
  | { ok: false; reason: PhotoRejection };

export async function inspectOdometerPhoto(
  file: File | null,
): Promise<PhotoResult> {
  if (file === null || file.size === 0) {
    return { ok: false, reason: "missing" };
  }
  if (file.size > MAX_PHOTO_BYTES) {
    return { ok: false, reason: "too_large" };
  }
  if (!ALLOWED_TYPES.includes(file.type as (typeof ALLOWED_TYPES)[number])) {
    return { ok: false, reason: "unsupported_type" };
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const extension = detectImageType(bytes);
  if (extension === null) {
    return { ok: false, reason: "not_an_image" };
  }

  return {
    ok: true,
    bytes,
    hash: createHash("sha256").update(bytes).digest("hex"),
    extension,
  };
}
