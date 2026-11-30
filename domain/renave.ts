/**
 * Parser do formato canônico Lastro de exportação RENAVE (CSV com cabeçalho
 * `placa,chassi,tipo,km,data_medicao`). Tudo ou nada: basta uma linha
 * inválida para o arquivo inteiro ser rejeitado, com o erro de cada linha.
 */
import {
  parseRenaveLine,
  type RenaveEntry,
  type RenaveLineError,
} from "./renaveLine";

export type { RenaveEntry, RenaveEventType, RenaveLineError } from "./renaveLine";

export const RENAVE_HEADER = ["placa", "chassi", "tipo", "km", "data_medicao"];
export const RENAVE_MAX_LINES = 5000;

/** `line` é 1-based e conta o cabeçalho (linha 1); 0 = arquivo inteiro. */
export type RenaveFileError =
  | { line: number; reason: RenaveLineError }
  | { line: number; reason: "empty_file" | "invalid_header" | "too_many_lines" };

export type RenaveParseResult =
  | { ok: true; entries: RenaveEntry[] }
  | { ok: false; errors: RenaveFileError[] };

function splitLines(text: string): string[] {
  const body = text.startsWith("\uFEFF") ? text.slice(1) : text;
  const lines = body.split(/\r?\n/);
  while (lines.length > 0 && lines[lines.length - 1].trim() === "") {
    lines.pop();
  }
  return lines;
}

function isHeader(line: string): boolean {
  const cells = line.split(",").map((c) => c.trim());
  return (
    cells.length === RENAVE_HEADER.length &&
    cells.every((cell, i) => cell === RENAVE_HEADER[i])
  );
}

function entryKey(e: RenaveEntry): string {
  return [e.plate, e.vin, e.type, e.km, e.measuredAt].join("|");
}

export function parseRenaveCsv(text: string): RenaveParseResult {
  const lines = splitLines(text);
  if (lines.length === 0) {
    return { ok: false, errors: [{ line: 0, reason: "empty_file" }] };
  }
  if (!isHeader(lines[0])) {
    return { ok: false, errors: [{ line: 1, reason: "invalid_header" }] };
  }
  const data = lines.slice(1);
  if (data.length === 0) {
    return { ok: false, errors: [{ line: 0, reason: "empty_file" }] };
  }
  if (data.length > RENAVE_MAX_LINES) {
    return { ok: false, errors: [{ line: 0, reason: "too_many_lines" }] };
  }

  const entries: RenaveEntry[] = [];
  const errors: RenaveFileError[] = [];
  const seen = new Set<string>();
  data.forEach((raw, i) => {
    const line = i + 2;
    const result = parseRenaveLine(raw);
    if (!result.ok) {
      errors.push({ line, reason: result.reason });
      return;
    }
    const key = entryKey(result.entry);
    if (seen.has(key)) {
      errors.push({ line, reason: "duplicate_line" });
      return;
    }
    seen.add(key);
    entries.push(result.entry);
  });
  return errors.length > 0 ? { ok: false, errors } : { ok: true, entries };
}
