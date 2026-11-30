/**
 * Validação de UMA linha do formato canônico Lastro de exportação RENAVE.
 * Função pura: sem Zod, sem I/O, sem relógio.
 */
import { isValidPlate, isValidVin, normalizeIdentifier } from "./plate";

export type RenaveEventType = "stock_entry" | "stock_exit";

export interface RenaveEntry {
  plate: string;
  vin: string;
  type: RenaveEventType;
  km: number;
  measuredAt: string;
}

export type RenaveLineError =
  | "wrong_column_count"
  | "quoted_field"
  | "invalid_plate"
  | "invalid_vin"
  | "invalid_type"
  | "invalid_km"
  | "invalid_date"
  | "duplicate_line";

export type RenaveLineResult =
  | { ok: true; entry: RenaveEntry }
  | { ok: false; reason: RenaveLineError };

const TYPES: Record<string, RenaveEventType> = {
  entrada: "stock_entry",
  saida: "stock_exit",
};

const ISO_WITH_OFFSET =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(\.\d{1,3})?(Z|[+-](\d{2}):(\d{2}))$/;

function daysInMonth(year: number, month: number): number {
  if (month === 2) {
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    return leap ? 29 : 28;
  }
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

/** ISO 8601 com hora e fuso explícito, e data de calendário real. */
export function isValidMeasurementDate(value: string): boolean {
  const m = ISO_WITH_OFFSET.exec(value);
  if (m === null) return false;
  const [year, month, day, hour, min, sec] = m.slice(1, 7).map(Number);
  if (month < 1 || month > 12) return false;
  if (day < 1 || day > daysInMonth(year, month)) return false;
  if (hour > 23 || min > 59 || sec > 59) return false;
  if (m[9] !== undefined && (Number(m[9]) > 14 || Number(m[10]) > 59)) {
    return false;
  }
  return true;
}

export function parseRenaveLine(line: string): RenaveLineResult {
  if (line.includes('"')) return { ok: false, reason: "quoted_field" };
  const cells = line.split(",").map((c) => c.trim());
  if (cells.length !== 5) return { ok: false, reason: "wrong_column_count" };
  const [rawPlate, rawVin, rawType, rawKm, measuredAt] = cells;

  const plate = normalizeIdentifier(rawPlate);
  if (!isValidPlate(plate)) return { ok: false, reason: "invalid_plate" };
  const vin = normalizeIdentifier(rawVin);
  if (rawVin.length === 0 || !isValidVin(vin)) {
    return { ok: false, reason: "invalid_vin" };
  }
  const type = Object.hasOwn(TYPES, rawType) ? TYPES[rawType] : undefined;
  if (type === undefined) return { ok: false, reason: "invalid_type" };
  if (!/^\d{1,9}$/.test(rawKm)) return { ok: false, reason: "invalid_km" };
  if (!isValidMeasurementDate(measuredAt)) {
    return { ok: false, reason: "invalid_date" };
  }
  return {
    ok: true,
    entry: { plate, vin, type, km: Number(rawKm), measuredAt },
  };
}
