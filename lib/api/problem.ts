/**
 * Erros da API v1 em `application/problem+json` (RFC 9457). Mensagens
 * genéricas: nada de texto do banco, stack ou dado da chave.
 */

export interface Problem {
  type: string;
  title: string;
  status: number;
  detail?: string;
  errors?: { path: string; message: string }[];
}

const TITLES: Record<number, string> = {
  401: "Chave de API ausente ou inválida",
  403: "Chave sem permissão para esta operação",
  404: "Recurso não encontrado",
  409: "Conflito de idempotência",
  422: "Requisição inválida",
  429: "Limite atingido",
  500: "Erro interno",
};

export function buildProblem(
  status: number,
  code: string,
  extra: Pick<Problem, "detail" | "errors"> = {},
): Problem {
  return {
    type: `https://lastro.app/problems/${code}`,
    title: TITLES[status] ?? "Erro",
    status,
    ...extra,
  };
}

export function problemResponse(
  problem: Problem,
  headers: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(problem), {
    status: problem.status,
    headers: { ...headers, "content-type": "application/problem+json" },
  });
}
