import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  buildPhotoPath,
  detectImageType,
  MAX_PHOTO_BYTES,
  parsePhotoPath,
  type PhotoLocation,
} from "@/domain/photoEvidence";
import type { PhotoStorage, StoredPhotoCheck } from "./PhotoStorage";

const BUCKET = "odometer-photos";
const MIME = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" } as const;

/**
 * Sempre com a sessão do membro: quem decide a pasta permitida é a policy do
 * bucket (current_org_ids + MFA), não este código. Sem `upsert`: o bucket não
 * tem policy de update, e foto enviada não é substituída.
 */
export class SupabasePhotoStorage implements PhotoStorage {
  constructor(private readonly client: SupabaseClient) {}

  async upload(location: PhotoLocation, bytes: Uint8Array): Promise<boolean> {
    const path = buildPhotoPath(location);
    if (path === null) {
      return false;
    }
    const { error } = await this.client.storage
      .from(BUCKET)
      .upload(path, bytes, { contentType: MIME[location.extension], upsert: false });
    // O caminho é o próprio hash: "já existe" significa bytes idênticos.
    return error === null || ("statusCode" in error && String(error.statusCode) === "409");
  }

  async createSignedUpload(location: PhotoLocation): Promise<{ path: string; token: string } | null> {
    const path = buildPhotoPath(location);
    if (path === null) {
      return null;
    }
    const { data, error } = await this.client.storage.from(BUCKET).createSignedUploadUrl(path);
    return error === null && data !== null ? { path: data.path, token: data.token } : null;
  }

  async verify(path: string): Promise<StoredPhotoCheck> {
    const location = parsePhotoPath(path);
    if (location === null) {
      return { ok: false, reason: "bad_path" };
    }
    const { data, error } = await this.client.storage.from(BUCKET).download(path);
    if (error !== null || data === null) {
      return { ok: false, reason: "not_found" };
    }
    if (data.size > MAX_PHOTO_BYTES) {
      return { ok: false, reason: "too_large" };
    }
    const bytes = new Uint8Array(await data.arrayBuffer());
    if (detectImageType(bytes) !== location.extension) {
      return { ok: false, reason: "not_an_image" };
    }
    if (createHash("sha256").update(bytes).digest("hex") !== location.hash) {
      return { ok: false, reason: "hash_mismatch" };
    }
    return { ok: true, location, bytes };
  }
}
