import { describe, expect, it } from "vitest";
import { buildPhotoPath, detectImageType, parsePhotoPath } from "@/domain/photoEvidence";

const ORG = "6f1d2c3b-0000-4000-8000-000000000001";
const VIN = "9BWZZZ377VT004251";
const HASH = "a".repeat(64);
const bytes = (...values: number[]) => new Uint8Array([...values, ...new Array(16).fill(0)]);

describe("detectImageType", () => {
  it("reconhece JPEG, PNG e WebP pelos bytes", () => {
    expect(detectImageType(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe("jpg");
    expect(detectImageType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toBe("png");
    expect(detectImageType(bytes(0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50))).toBe("webp");
  });

  it("não confunde um RIFF de áudio com WebP", () => {
    expect(detectImageType(bytes(0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x41, 0x56, 0x45))).toBeNull();
  });

  it("recusa o que não é imagem", () => {
    expect(detectImageType(bytes(0x25, 0x50, 0x44, 0x46))).toBeNull();
    expect(detectImageType(new Uint8Array())).toBeNull();
  });
});

describe("caminho da foto", () => {
  it("monta e lê de volta org/vin/hash.ext", () => {
    const path = buildPhotoPath({ orgId: ORG, vin: VIN, hash: HASH, extension: "jpg" });
    expect(path).toBe(`${ORG}/${VIN}/${HASH}.jpg`);
    expect(parsePhotoPath(path ?? "")).toEqual({ orgId: ORG, vin: VIN, hash: HASH, extension: "jpg" });
  });

  it("recusa peças fora do formato", () => {
    expect(buildPhotoPath({ orgId: "../x", vin: VIN, hash: HASH, extension: "jpg" })).toBeNull();
    expect(buildPhotoPath({ orgId: ORG, vin: "ABC", hash: HASH, extension: "jpg" })).toBeNull();
    expect(buildPhotoPath({ orgId: ORG, vin: VIN, hash: "XYZ", extension: "jpg" })).toBeNull();
  });

  it("não aceita caminho com travessia ou extensão estranha", () => {
    expect(parsePhotoPath(`${ORG}/../${VIN}/${HASH}.jpg`)).toBeNull();
    expect(parsePhotoPath(`${ORG}/${VIN}/${HASH}.svg`)).toBeNull();
    expect(parsePhotoPath(`${ORG}/${VIN}/${HASH}.jpg/x`)).toBeNull();
  });
});
