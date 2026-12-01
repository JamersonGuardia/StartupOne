import { describe, expect, it } from "vitest";
import {
  hasScope,
  isValidIdempotencyKey,
  parseBearer,
  resolveKeyMode,
} from "@/domain/apiKey";
import { canonicalJson } from "@/domain/canonicalJson";
import { interpretInsertResult } from "@/lib/api/insertResult";
import { buildOpenApiDocument } from "@/lib/api/openapi";
import { buildProblem, problemResponse } from "@/lib/api/problem";
import { apiEventBodySchema, toRpcEvent } from "@/lib/api/schemas";

const body43 = "A".repeat(42) + "_";
const live = `lst_live_${body43}`;
const test = `lst_test_${body43}`;

describe("parseBearer", () => {
  it("aceita a chave do modo do servidor", () => {
    expect(parseBearer(`Bearer ${live}`, "live")).toEqual({ ok: true, rawKey: live });
  });
  it("recusa a chave do outro modo", () => {
    expect(parseBearer(`Bearer ${test}`, "live")).toEqual({ ok: false, reason: "wrong_mode" });
    expect(parseBearer(`Bearer ${live}`, "test")).toEqual({ ok: false, reason: "wrong_mode" });
  });
  it("recusa header ausente ou malformado", () => {
    expect(parseBearer(null, "live")).toEqual({ ok: false, reason: "missing" });
    expect(parseBearer(live, "live")).toEqual({ ok: false, reason: "malformed" });
    expect(parseBearer("Bearer lst_live_curta", "live")).toEqual({ ok: false, reason: "malformed" });
  });
});

describe("regras da chave", () => {
  it("escopo precisa estar na chave", () => {
    expect(hasScope(["reports:read"], "events:write")).toBe(false);
    expect(hasScope(["events:write"], "events:write")).toBe(true);
  });
  it("modo padrão é live", () => {
    expect(resolveKeyMode(undefined)).toBe("live");
    expect(resolveKeyMode("test")).toBe("test");
    expect(resolveKeyMode("qualquer")).toBe("live");
  });
  it("valida a Idempotency-Key", () => {
    expect(isValidIdempotencyKey("pedido-123")).toBe(true);
    expect(isValidIdempotencyKey("curta")).toBe(false);
    expect(isValidIdempotencyKey(null)).toBe(false);
  });
});

describe("canonicalJson", () => {
  it("ignora a ordem das chaves", () => {
    expect(canonicalJson({ b: 1, a: [1, { d: null, c: "x" }] })).toBe(
      canonicalJson({ a: [1, { c: "x", d: null }], b: 1 }),
    );
  });
  it("preserva a ordem dos arrays", () => {
    expect(canonicalJson([1, 2])).not.toBe(canonicalJson([2, 1]));
  });
});

describe("corpo do evento", () => {
  const valid = {
    vin: "9BWZZZ377VT004251",
    serviceType: "oil_change",
    serviceDate: "2026-11-01",
    odometerKm: 42000,
  };
  it("aplica padrões e monta o corpo da RPC", () => {
    const parsed = apiEventBodySchema.parse(valid);
    expect(toRpcEvent(parsed)).toMatchObject({
      vin: valid.vin,
      fiscal_doc_kind: "none",
      fiscal_doc_key: null,
      service_items: [],
    });
  });
  it("recusa organização ou canal no corpo", () => {
    expect(apiEventBodySchema.safeParse({ ...valid, orgId: "x" }).success).toBe(false);
  });
  it("recusa chave de NFS-e declarada como NF-e", () => {
    const fiscalDoc = { kind: "nfe", key: "1".repeat(50) };
    expect(apiEventBodySchema.safeParse({ ...valid, fiscalDoc }).success).toBe(false);
  });
});

describe("resultado da RPC", () => {
  it("201 e 200 viram evento", () => {
    const id = "00000000-0000-4000-8000-000000000001";
    expect(interpretInsertResult({ status: 200, event_id: id })).toEqual({
      kind: "event", status: 200, eventId: id,
    });
  });
  it("erros viram problem+json", () => {
    const outcome = interpretInsertResult({ status: 409, reason: "idempotency_conflict" });
    expect(outcome).toMatchObject({ kind: "problem", problem: { status: 409 } });
  });
  it("problem+json tem o content-type certo", () => {
    const response = problemResponse(buildProblem(401, "invalid_key"));
    expect(response.status).toBe(401);
    expect(response.headers.get("content-type")).toBe("application/problem+json");
  });
});

describe("OpenAPI", () => {
  it("gera 3.1 com os schemas Zod", () => {
    const doc = buildOpenApiDocument() as { openapi: string; components: { schemas: object } };
    expect(doc.openapi).toBe("3.1.0");
    expect(Object.keys(doc.components.schemas)).toEqual(
      expect.arrayContaining(["NewEvent", "CreatedEvent", "Problem"]),
    );
  });
});
