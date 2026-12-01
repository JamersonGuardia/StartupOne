/**
 * Regras puras da foto do odômetro (spec §4.3 e §5.1): onde ela mora no
 * Storage e como reconhecer uma imagem pelos próprios bytes. Sem I/O.
 */

export type PhotoExtension = "jpg" | "png" | "webp";

export const MAX_PHOTO_BYTES = 8 * 1024 * 1024;

/** Assinaturas de arquivo: o content-type declarado pelo cliente mente. */
const MAGIC_NUMBERS: ReadonlyArray<{ ext: PhotoExtension; bytes: number[] }> = [
  { ext: "jpg", bytes: [0xff, 0xd8, 0xff] },
  { ext: "png", bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
  // WebP: "RIFF" .... "WEBP" — conferir as duas partes, RIFF sozinho também é WAV/AVI.
  { ext: "webp", bytes: [0x52, 0x49, 0x46, 0x46] },
];

const WEBP_TAG = [0x57, 0x45, 0x42, 0x50];

export function detectImageType(bytes: Uint8Array): PhotoExtension | null {
  const match = MAGIC_NUMBERS.find(({ bytes: magic }) =>
    magic.every((byte, index) => bytes[index] === byte),
  );
  if (match === undefined) {
    return null;
  }
  if (match.ext === "webp" && !WEBP_TAG.every((byte, i) => bytes[8 + i] === byte)) {
    return null;
  }
  return match.ext;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const VIN = /^[A-HJ-NPR-Z0-9]{17}$/;
const SHA256 = /^[a-f0-9]{64}$/;
const PATH = /^([0-9a-f-]{36})\/([A-HJ-NPR-Z0-9]{17})\/([a-f0-9]{64})\.(jpg|png|webp)$/;

export interface PhotoLocation {
  orgId: string;
  vin: string;
  hash: string;
  extension: PhotoExtension;
}

/** Caminho endereçado pelo conteúdo: org/vin/<sha256>.<ext>. null se algo não bate. */
export function buildPhotoPath(location: PhotoLocation): string | null {
  const { orgId, vin, hash, extension } = location;
  if (!UUID.test(orgId) || !VIN.test(vin) || !SHA256.test(hash)) {
    return null;
  }
  return `${orgId}/${vin}/${hash}.${extension}`;
}

export function parsePhotoPath(path: string): PhotoLocation | null {
  const match = PATH.exec(path);
  if (match === null || !UUID.test(match[1])) {
    return null;
  }
  return {
    orgId: match[1],
    vin: match[2],
    hash: match[3],
    extension: match[4] as PhotoExtension,
  };
}
