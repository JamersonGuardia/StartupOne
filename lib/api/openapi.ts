import { z } from "zod";
import { apiEventBodySchema, createdEventSchema, problemSchema } from "./schemas";

const ref = (id: string) => ({ $ref: `#/components/schemas/${id}` });
const err = (description: string) => ({
  description,
  content: { "application/problem+json": { schema: ref("Problem") } },
});
const created = (description: string) => ({
  description,
  content: { "application/json": { schema: ref("CreatedEvent") } },
});

/** OpenAPI 3.1 gerada dos MESMOS schemas Zod que validam as requisições. */
export function buildOpenApiDocument(): Record<string, unknown> {
  const registry = z.registry<{ id: string }>();
  registry.add(apiEventBodySchema, { id: "NewEvent" });
  registry.add(createdEventSchema, { id: "CreatedEvent" });
  registry.add(problemSchema, { id: "Problem" });
  const { schemas } = z.toJSONSchema(registry, {
    io: "input",
    uri: (id) => `#/components/schemas/${id}`,
  });

  return {
    openapi: "3.1.0",
    info: { title: "Lastro API", version: "1.0.0" },
    servers: [{ url: "/api/v1" }],
    components: {
      schemas,
      securitySchemes: { bearer: { type: "http", scheme: "bearer" } },
    },
    security: [{ bearer: [] }],
    paths: {
      "/events": {
        post: {
          summary: "Registra um serviço em nome da organização da chave (events:write)",
          parameters: [{
            name: "Idempotency-Key", in: "header", required: true,
            schema: { type: "string", pattern: "^[A-Za-z0-9_.:-]{8,128}$" },
          }],
          requestBody: {
            required: true,
            content: { "application/json": { schema: ref("NewEvent") } },
          },
          responses: {
            "201": created("Criado"),
            "200": created("Replay idempotente"),
            "401": err("Chave ausente ou inválida"),
            "403": err("Chave sem o escopo"),
            "409": err("Mesma Idempotency-Key com outro corpo"),
            "422": err("Validação"),
            "429": err("Limite atingido"),
          },
        },
      },
      "/vehicles/{identifier}/report": {
        get: {
          summary: "Relatório do veículo por placa ou VIN (reports:read)",
          parameters: [{
            name: "identifier", in: "path", required: true, schema: { type: "string" },
          }],
          responses: {
            "200": { description: "Mesmo DTO do relatório da página" },
            "401": err("Chave ausente ou inválida"),
            "403": err("Chave sem o escopo"),
            "404": err("Veículo não encontrado"),
            "422": err("Identificador inválido"),
          },
        },
      },
    },
  };
}
