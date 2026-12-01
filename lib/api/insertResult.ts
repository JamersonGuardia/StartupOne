import { buildProblem, problemResponse, type Problem } from "./problem";
import type { RpcInsertResult } from "./schemas";

export type InsertOutcome =
  | { kind: "event"; status: 200 | 201; eventId: string }
  | { kind: "problem"; problem: Problem };

/** Traduz o resultado da RPC api_insert_event (puro, testável). */
export function interpretInsertResult(result: RpcInsertResult): InsertOutcome {
  if (result.status === 200 || result.status === 201) {
    if (result.event_id === undefined) {
      return { kind: "problem", problem: buildProblem(500, "internal") };
    }
    return { kind: "event", status: result.status, eventId: result.event_id };
  }
  return { kind: "problem", problem: buildProblem(result.status, result.reason ?? "error") };
}

export function insertResultResponse(
  result: RpcInsertResult,
  headers: Record<string, string>,
): Response {
  const outcome = interpretInsertResult(result);
  if (outcome.kind === "problem") return problemResponse(outcome.problem, headers);
  return Response.json({ eventId: outcome.eventId }, { status: outcome.status, headers });
}
