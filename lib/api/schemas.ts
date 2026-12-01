import { z } from "zod";
import type { JsonValue } from "@/domain/canonicalJson";
import { isValidVin } from "@/domain/plate";
import { serviceItemSchema } from "@/lib/schema";

/**
 * Contrato da API v1. Os MESMOS schemas validam a requisição e geram a
 * OpenAPI (lib/api/openapi.ts): o documento não tem como divergir do código.
 * Organização, canal e carimbo não fazem parte do corpo: vêm da chave.
 */
export const apiEventBodySchema = z
  .strictObject({
    vin: z.string().refine(isValidVin, "VIN inválido"),
    serviceType: z.enum([
      "scheduled_maintenance",
      "oil_change",
      "brakes",
      "tires",
      "suspension",
      "electrical",
      "other",
    ]),
    serviceDate: z.iso.date(),
    odometerKm: z.number().int().min(0).max(2_000_000),
    description: z.string().max(2000).default(""),
    items: z.array(serviceItemSchema).max(12).default([]),
    nextServiceKm: z.number().int().min(0).max(2_000_000).nullable().default(null),
    fiscalDoc: z
      .strictObject({
        kind: z.enum(["nfe", "nfse"]),
        key: z.string().regex(/^(\d{44}|\d{50})$/),
      })
      .refine((d) => (d.kind === "nfe" ? d.key.length === 44 : d.key.length === 50), {
        message: "chave não corresponde ao tipo do documento",
      })
      .nullable()
      .default(null),
    correction: z
      .strictObject({
        eventId: z.uuid(),
        reason: z.string().min(10).max(500),
      })
      .nullable()
      .default(null),
  })
  .meta({ id: "NewEvent" });

export type ApiEventBody = z.infer<typeof apiEventBodySchema>;

export const createdEventSchema = z
  .object({ eventId: z.uuid() })
  .meta({ id: "CreatedEvent" });

export const problemSchema = z
  .object({
    type: z.string(),
    title: z.string(),
    status: z.number().int(),
    detail: z.string().optional(),
    errors: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
  })
  .meta({ id: "Problem" });

/** Corpo para a RPC api_insert_event (nomes das colunas do livro). */
export function toRpcEvent(body: ApiEventBody): { [key: string]: JsonValue } {
  return {
    vin: body.vin,
    service_type: body.serviceType,
    service_date: body.serviceDate,
    odometer_km: body.odometerKm,
    description: body.description,
    service_items: body.items,
    next_service_km: body.nextServiceKm,
    fiscal_doc_kind: body.fiscalDoc?.kind ?? "none",
    fiscal_doc_key: body.fiscalDoc?.key ?? null,
    corrects_event_id: body.correction?.eventId ?? null,
    correction_reason: body.correction?.reason ?? null,
  };
}

/** Resultado da RPC, validado antes de virar resposta. */
export const rpcInsertResultSchema = z.object({
  status: z.union([
    z.literal(200), z.literal(201), z.literal(401), z.literal(403),
    z.literal(409), z.literal(422), z.literal(429),
  ]),
  event_id: z.uuid().optional(),
  reason: z.string().optional(),
});

export type RpcInsertResult = z.infer<typeof rpcInsertResultSchema>;
