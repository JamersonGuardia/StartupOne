import { describe, expect, it } from "vitest";
import { ambientePsql, autorizarReset, refDoProjeto } from "../scripts/lib/reset-demo-guards.mjs";

const REF = "abcdefghijklmnopqrst";
const PROD = "zyxwvutsrqponmlkjihg";
const direta = `postgresql://postgres:s%40nha@db.${REF}.supabase.co:5432/postgres`;
const pooler = `postgresql://postgres.${REF}:x@aws-0-sa-east-1.pooler.supabase.com:6543/postgres`;

describe("reset da demonstração", () => {
  it("lê o ref na conexão direta e no pooler", () => {
    expect(refDoProjeto(direta)).toBe(REF);
    expect(refDoProjeto(pooler)).toBe(REF);
    expect(refDoProjeto("postgresql://postgres:postgres@127.0.0.1:57622/postgres")).toBeNull();
    expect(refDoProjeto("nada")).toBeNull();
  });

  it("recusa sem confirmação ou com confirmação de outro projeto", () => {
    expect(() => autorizarReset({ DATABASE_URL: direta })).toThrow(/LASTRO_DEMO_RESET_CONFIRM/);
    expect(() => autorizarReset({ DATABASE_URL: direta, LASTRO_DEMO_RESET_CONFIRM: PROD })).toThrow(/Recusado/);
  });

  it("recusa produção mesmo confirmada", () => {
    const env = { DATABASE_URL: `postgresql://p:x@db.${PROD}.supabase.co:5432/postgres`,
      LASTRO_DEMO_RESET_CONFIRM: PROD, LASTRO_PRODUCTION_REF: PROD };
    expect(() => autorizarReset(env)).toThrow(/PRODUÇÃO/);
  });

  it("recusa sem DATABASE_URL ou com host que não é Supabase", () => {
    expect(() => autorizarReset({})).toThrow(/DATABASE_URL/);
    expect(() => autorizarReset({ DATABASE_URL: "postgresql://p:x@127.0.0.1/postgres",
      LASTRO_DEMO_RESET_CONFIRM: REF })).toThrow(/ref/);
  });

  it("autoriza a demonstração confirmada e passa a senha por variável", () => {
    expect(autorizarReset({ DATABASE_URL: direta, LASTRO_DEMO_RESET_CONFIRM: REF,
      LASTRO_PRODUCTION_REF: PROD })).toBe(REF);
    expect(ambientePsql(direta)).toMatchObject({ PGHOST: `db.${REF}.supabase.co`, PGPASSWORD: "s@nha" });
  });
});
