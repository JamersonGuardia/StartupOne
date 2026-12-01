import { needsSecondReading } from "@/domain/ocrCascade";
import type { OdometerReader, OdometerReading } from "./OdometerReader";

export interface CascadeReading extends OdometerReading {
  /** Tempo total da cascata, gravado no evento para calibrar o provedor padrão. */
  latencyMs: number;
}

/**
 * Lê com o primeiro leitor e só chama o segundo quando a primeira leitura
 * falhou ou ficou com confiança baixa. Se o segundo também não ler, vale a
 * primeira leitura: "não li" do segundo não apaga um palpite do primeiro.
 * A oficina sempre confirma o km na tela; a cascata só atesta a foto.
 */
export class CascadeOdometerReader {
  constructor(
    private readonly primary: OdometerReader,
    private readonly secondary: OdometerReader | null,
    private readonly now: () => number = Date.now,
  ) {}

  async read(image: Uint8Array): Promise<CascadeReading> {
    const startedAt = this.now();
    const first = await this.primary.read(image);
    if (this.secondary === null || !needsSecondReading(first.km, first.confidence)) {
      return { ...first, latencyMs: this.now() - startedAt };
    }
    const second = await this.secondary.read(image);
    const chosen = second.km !== null ? second : first;
    return { ...chosen, latencyMs: this.now() - startedAt };
  }
}
