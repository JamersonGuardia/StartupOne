import { describe, expect, it } from "vitest";
import { parseRenaveCsv, RENAVE_MAX_LINES } from "@/domain/renave";

const HEADER = "placa,chassi,tipo,km,data_medicao";
const VIN = "9BWZZZ377VT004251";
const ROW = `ABC1D23,${VIN},entrada,45200,2026-11-20T14:30:00-03:00`;
const ROW2 = `abc-1234,${VIN},saida,45310,2026-11-25T09:00:00-03:00`;

function csv(...rows: string[]): string {
  return [HEADER, ...rows].join("\n");
}

function firstReason(text: string): string | undefined {
  const r = parseRenaveCsv(text);
  return r.ok ? undefined : r.errors[0].reason;
}

describe("parseRenaveCsv", () => {
  it("converte arquivo válido em eventos de estoque", () => {
    const r = parseRenaveCsv(csv(ROW, ROW2) + "\n");
    expect(r).toEqual({
      ok: true,
      entries: [
        { plate: "ABC1D23", vin: VIN, type: "stock_entry", km: 45200, measuredAt: "2026-11-20T14:30:00-03:00" },
        { plate: "ABC1234", vin: VIN, type: "stock_exit", km: 45310, measuredAt: "2026-11-25T09:00:00-03:00" },
      ],
    });
  });

  it("tolera BOM, CRLF e espaços nas células", () => {
    const text = "\uFEFF" + HEADER + "\r\n" + ` ABC1D23 , ${VIN} ,entrada, 0 ,2026-01-01T00:00:00Z\r\n`;
    const r = parseRenaveCsv(text);
    expect(r.ok).toBe(true);
  });

  it.each([
    ["placa", `XX12,${VIN},entrada,1,2026-11-20T14:30:00-03:00`, "invalid_plate"],
    ["chassi", "ABC1D23,9BWZZZ377VT00425I,entrada,1,2026-11-20T14:30:00-03:00", "invalid_vin"],
    ["tipo", `ABC1D23,${VIN},venda,1,2026-11-20T14:30:00-03:00`, "invalid_type"],
    ["km negativo", `ABC1D23,${VIN},entrada,-1,2026-11-20T14:30:00-03:00`, "invalid_km"],
    ["km decimal", `ABC1D23,${VIN},entrada,1.5,2026-11-20T14:30:00-03:00`, "invalid_km"],
    ["data sem fuso", `ABC1D23,${VIN},entrada,1,2026-11-20T14:30:00`, "invalid_date"],
    ["data sem hora", `ABC1D23,${VIN},entrada,1,2026-11-20`, "invalid_date"],
    ["data inexistente", `ABC1D23,${VIN},entrada,1,2026-02-30T10:00:00-03:00`, "invalid_date"],
    ["aspas", `"ABC1D23",${VIN},entrada,1,2026-11-20T14:30:00-03:00`, "quoted_field"],
    ["colunas a mais", `${ROW},extra`, "wrong_column_count"],
    ["colunas a menos", `ABC1D23,${VIN},entrada,1`, "wrong_column_count"],
  ])("rejeita %s", (_name, row, reason) => {
    expect(firstReason(csv(row))).toBe(reason);
  });

  it("aceita 29/02 em ano bissexto", () => {
    expect(parseRenaveCsv(csv(`ABC1D23,${VIN},entrada,1,2028-02-29T10:00:00+00:00`)).ok).toBe(true);
  });

  it("rejeita cabeçalho errado", () => {
    expect(parseRenaveCsv(`placa,vin,tipo,km,data\n${ROW}`)).toEqual({
      ok: false,
      errors: [{ line: 1, reason: "invalid_header" }],
    });
  });

  it.each(["", "\n\n", "\uFEFF", HEADER, HEADER + "\r\n"])("rejeita arquivo vazio %#", (text) => {
    expect(firstReason(text)).toBe("empty_file");
  });

  it("aponta linhas duplicadas", () => {
    const r = parseRenaveCsv(csv(ROW, ROW2, ROW));
    expect(r).toEqual({ ok: false, errors: [{ line: 4, reason: "duplicate_line" }] });
  });

  it("rejeita mais de 5000 linhas e aceita exatamente 5000", () => {
    const row = (i: number) => `ABC1D23,${VIN},entrada,${i},2026-11-20T14:30:00-03:00`;
    const many = (n: number) => csv(...Array.from({ length: n }, (_, i) => row(i)));
    expect(parseRenaveCsv(many(RENAVE_MAX_LINES)).ok).toBe(true);
    expect(firstReason(many(RENAVE_MAX_LINES + 1))).toBe("too_many_lines");
  });

  it("rejeita o arquivo inteiro quando uma linha é inválida", () => {
    const r = parseRenaveCsv(csv(ROW, `ABC1D23,${VIN},entrada,abc,2026-11-20T14:30:00-03:00`, ROW2));
    expect(r).toEqual({ ok: false, errors: [{ line: 3, reason: "invalid_km" }] });
    expect("entries" in r).toBe(false);
  });
});
