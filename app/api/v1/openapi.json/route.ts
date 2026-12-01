import { buildOpenApiDocument } from "@/lib/api/openapi";

/** GET /api/v1/openapi.json: contrato gerado dos schemas Zod. */
export function GET(): Response {
  return Response.json(buildOpenApiDocument());
}
