import { describe, expect, it, vi } from "vitest";
import { CascadeOdometerReader } from "@/lib/odometer/CascadeOdometerReader";
import type { OdometerReader, OdometerReading } from "@/lib/odometer/OdometerReader";

function reader(result: OdometerReading): OdometerReader & { read: ReturnType<typeof vi.fn> } {
  return { read: vi.fn(async () => result) };
}

const image = new Uint8Array([0xff, 0xd8, 0xff]);
const clock = () => 0;

describe("CascadeOdometerReader", () => {
  it("fica com a leitura local quando ela é confiável", async () => {
    const local = reader({ km: 48213, confidence: 0.75, provider: "tesseract" });
    const vision = reader({ km: 1, confidence: 0.9, provider: "visao" });
    const result = await new CascadeOdometerReader(local, vision, clock).read(image);
    expect(result).toMatchObject({ km: 48213, provider: "tesseract" });
    expect(vision.read).not.toHaveBeenCalled();
  });

  it("chama o segundo leitor quando a confiança local é baixa", async () => {
    const local = reader({ km: 48218, confidence: 0.25, provider: "tesseract" });
    const vision = reader({ km: 48213, confidence: 0.9, provider: "visao" });
    const result = await new CascadeOdometerReader(local, vision, clock).read(image);
    expect(result).toMatchObject({ km: 48213, provider: "visao" });
  });

  it("mantém o palpite local quando o segundo também não lê", async () => {
    const local = reader({ km: 48218, confidence: 0.25, provider: "tesseract" });
    const vision = reader({ km: null, confidence: 0, provider: "visao" });
    const result = await new CascadeOdometerReader(local, vision, clock).read(image);
    expect(result).toMatchObject({ km: 48218, provider: "tesseract" });
  });

  it("sem segundo leitor configurado, devolve a leitura local", async () => {
    const local = reader({ km: null, confidence: 0, provider: "tesseract" });
    const result = await new CascadeOdometerReader(local, null, clock).read(image);
    expect(result).toMatchObject({ km: null, provider: "tesseract", latencyMs: 0 });
  });
});
