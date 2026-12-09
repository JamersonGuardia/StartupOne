import { describe, expect, it } from "vitest";
import { resolveCorrections, type Correctable } from "@/domain/corrections";

interface TestEvent extends Correctable {
  km: number;
}

function event(id: string, km: number, correctsEventId?: string): TestEvent {
  return { id, km, correctsEventId };
}

const ids = (events: readonly TestEvent[]) => events.map((e) => e.id);

describe("resolveCorrections", () => {
  it("sem correção, tudo vale e nada foi superado", () => {
    const events = [event("a", 10000), event("b", 20000)];
    const result = resolveCorrections(events);
    expect(ids(result.effective)).toEqual(["a", "b"]);
    expect(result.corrected).toEqual([]);
    expect(result.correctedBy.size).toBe(0);
  });

  it("lista vazia devolve tudo vazio", () => {
    const result = resolveCorrections<TestEvent>([]);
    expect(result.effective).toEqual([]);
    expect(result.corrected).toEqual([]);
  });

  it("cadeia linear: a correção vale e o original fica como corrigido", () => {
    const events = [event("a", 10000), event("b", 200000), event("b2", 20000, "b")];
    const result = resolveCorrections(events);
    expect(ids(result.effective)).toEqual(["a", "b2"]);
    expect(ids(result.corrected)).toEqual(["b"]);
    expect(result.correctedBy.get("b")).toBe("b2");
  });

  it("correção encadeada: só a última versão vale", () => {
    const events = [
      event("a", 10000),
      event("a2", 11000, "a"),
      event("a3", 10100, "a2"),
    ];
    const result = resolveCorrections(events);
    expect(ids(result.effective)).toEqual(["a3"]);
    expect(ids(result.corrected)).toEqual(["a", "a2"]);
  });

  it("mantém a ordem de entrada, mesmo com a correção antes do original", () => {
    const events = [event("b2", 20000, "b"), event("a", 10000), event("b", 200000)];
    const result = resolveCorrections(events);
    expect(ids(result.effective)).toEqual(["b2", "a"]);
    expect(ids(result.corrected)).toEqual(["b"]);
  });

  it("correção de um evento fora da lista vale e não supera nada", () => {
    const events = [event("a", 10000), event("x2", 15000, "fora-da-lista")];
    const result = resolveCorrections(events);
    expect(ids(result.effective)).toEqual(["a", "x2"]);
    expect(result.corrected).toEqual([]);
  });

  it("aceita correctsEventId nulo como evento comum", () => {
    const events: TestEvent[] = [{ id: "a", km: 1, correctsEventId: null }];
    expect(ids(resolveCorrections(events).effective)).toEqual(["a"]);
  });

  it("ignora um evento que aponta para si mesmo", () => {
    const events = [event("a", 10000, "a")];
    const result = resolveCorrections(events);
    expect(ids(result.effective)).toEqual(["a"]);
    expect(result.corrected).toEqual([]);
  });
});
