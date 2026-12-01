import { isValidIdempotencyKey } from "@/domain/apiKey";
import { canonicalJson } from "@/domain/canonicalJson";
import { authenticate, sha256Hex } from "@/lib/api/authenticate";
import { insertResultResponse } from "@/lib/api/insertResult";
import { buildProblem, problemResponse } from "@/lib/api/problem";
import { apiEventBodySchema, toRpcEvent } from "@/lib/api/schemas";
import { apiGateway } from "@/lib/repository";

/**
 * POST /api/v1/events: registra um serviço no livro em nome da organização
 * DA CHAVE (escopo events:write). Idempotency-Key obrigatório: repetir com o
 * mesmo corpo devolve 200 e o mesmo evento; com outro corpo, 409.
 */
export async function POST(request: Request): Promise<Response> {
  const auth = await authenticate(request, "events:write");
  if (!auth.ok) return auth.response;

  const idempotencyKey = request.headers.get("idempotency-key");
  if (!isValidIdempotencyKey(idempotencyKey)) {
    return problemResponse(buildProblem(422, "idempotency_key_required", {
      detail: "Envie o header Idempotency-Key (8 a 128 caracteres: letras, números, _ . : -).",
    }), auth.headers);
  }

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return problemResponse(buildProblem(422, "invalid_json"), auth.headers);
  }
  const parsed = apiEventBodySchema.safeParse(raw);
  if (!parsed.success) {
    return problemResponse(buildProblem(422, "validation", {
      errors: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    }), auth.headers);
  }

  // O hash é do corpo JÁ validado e com padrões aplicados: dois corpos que
  // gravariam o mesmo evento não geram conflito à toa.
  const event = toRpcEvent(parsed.data);
  try {
    const result = await apiGateway.insertEvent({
      keyHash: auth.keyHash,
      idempotencyKey,
      requestHash: sha256Hex(canonicalJson(event)),
      event,
    });
    return insertResultResponse(result, auth.headers);
  } catch {
    return problemResponse(buildProblem(500, "internal"));
  }
}
