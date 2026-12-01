import { compareOdometerReading } from "./odometerReading";

/**
 * Regras puras da cascata de leitura do odômetro (spec §5, A11): quão
 * confiável é a leitura do OCR local e quando vale pedir uma segunda leitura.
 */

/**
 * Fração das variantes da imagem que enxergaram o km escolhido. Uma leitura
 * que só uma variante viu, entre quatro, é frágil; quatro de quatro é firme.
 */
export function readingConfidence(
  perVariant: readonly number[][],
  km: number | null,
): number {
  if (km === null || perVariant.length === 0) {
    return 0;
  }
  const agreeing = perVariant.filter((candidates) => candidates.includes(km)).length;
  return agreeing / perVariant.length;
}

/** Abaixo disso, a leitura local não basta e a cascata tenta o leitor seguinte. */
export const CONFIDENCE_THRESHOLD = 0.5;

export function needsSecondReading(km: number | null, confidence: number): boolean {
  return km === null || confidence < CONFIDENCE_THRESHOLD;
}

export interface ReaderResult {
  km: number | null;
  confidence: number;
  provider: string;
}

/**
 * Junta a leitura local com a segunda leitura sem deixar uma sobrepor a
 * outra em silêncio: dois leitores que divergem não atestam nada, e a
 * leitura que só o modelo de visão fez vale menos que a confirmada pelos dois.
 */
export function combineReadings(first: ReaderResult, second: ReaderResult): ReaderResult {
  if (second.km === null) {
    return first;
  }
  if (first.km === null) {
    return { ...second, confidence: Math.min(second.confidence, VISION_ONLY_CONFIDENCE) };
  }
  if (compareOdometerReading(first.km, second.km).match !== "match") {
    return { km: null, confidence: 0, provider: `${first.provider}+${second.provider}:divergem` };
  }
  return { km: second.km, confidence: 1, provider: `${first.provider}+${second.provider}` };
}

/** Leitura só do modelo de visão: aceita, mas abaixo de uma confirmada. */
export const VISION_ONLY_CONFIDENCE = 0.6;
