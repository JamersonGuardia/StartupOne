/**
 * Serialização canônica para o hash do corpo da requisição (idempotência):
 * chaves de objeto em ordem, sem espaços. Dois corpos com o mesmo conteúdo e
 * outra ordem de chaves geram o mesmo texto, logo o mesmo hash.
 */
export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

export function canonicalJson(value: JsonValue): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(canonicalJson).join(",")}]`;
  }
  const entries = Object.keys(value)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`);
  return `{${entries.join(",")}}`;
}
