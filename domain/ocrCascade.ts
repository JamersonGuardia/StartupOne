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
