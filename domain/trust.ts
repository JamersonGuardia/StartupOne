import type { AttestorType } from "./types";

/**
 * Hierarquia de confiança por evento (spec §5.2). O relatório mostra o nível
 * de cada evento e, numa anomalia entre dois eventos, qual lado merece mais
 * crédito. A detecção de anomalia em si não muda com o nível.
 *
 * A confiança vem de QUEM atestou e de QUANTA evidência veio junto: registro
 * oficial vale mais que concessionária, que vale mais que oficina, que vale
 * mais que o dono. Evidência que falhou (foto que não bate, nota cancelada)
 * rebaixa tudo, porque é sinal ativo de problema, não só falta de prova.
 */

export type TrustLevel = "official" | "high" | "medium" | "low";

/** Canal por onde o evento entrou no livro (`source_channel`). */
export type SourceChannel =
  | "seed"
  | "app"
  | "api"
  | "xml_import"
  | "renave_export"
  | "admin";

/** Situação do documento fiscal (`fiscal_doc_status`). */
export type FiscalDocState =
  | "not_provided"
  | "structure_valid"
  | "confirmed"
  | "cancelled"
  | "not_found";

export interface TrustInput {
  attestor: AttestorType;
  sourceChannel: SourceChannel;
  fiscalDocKind: "nfe" | "nfse" | "none";
  fiscalDocStatus: FiscalDocState;
  /** Há foto do odômetro gravada (hash presente). */
  hasPhoto: boolean;
  /** Conferência do km da foto; ausente quando não houve leitura. */
  photoReading?: "match" | "mismatch" | "unreadable";
}

const OFFICIAL_ATTESTORS: ReadonlySet<AttestorType> = new Set(["registry", "inspection"]);
const DEALER_ATTESTORS: ReadonlySet<AttestorType> = new Set([
  "dealership",
  "authorized_service",
]);
const WORKSHOP_ATTESTORS: ReadonlySet<AttestorType> = new Set([
  "independent_workshop",
  "reseller",
]);

/** Do menos ao mais confiável: a posição é a força do nível. */
export const TRUST_ORDER: readonly TrustLevel[] = ["low", "medium", "high", "official"];

function hasValidFiscalDoc(input: TrustInput): boolean {
  return (
    input.fiscalDocKind !== "none" &&
    (input.fiscalDocStatus === "structure_valid" || input.fiscalDocStatus === "confirmed")
  );
}

/** Algo que deveria provar o evento e falhou, ou a prova mínima não existe. */
function isWeak(input: TrustInput): boolean {
  return (
    input.attestor === "owner" ||
    !input.hasPhoto ||
    input.fiscalDocKind === "none" ||
    input.photoReading === "mismatch" ||
    input.fiscalDocStatus === "cancelled" ||
    input.fiscalDocStatus === "not_found"
  );
}

export function trustLevel(input: TrustInput): TrustLevel {
  // O registro oficial vem antes de tudo: a exportação do RENAVE e a vistoria
  // não trazem foto nem nota, e nem por isso valem menos.
  if (input.sourceChannel === "renave_export" || OFFICIAL_ATTESTORS.has(input.attestor)) {
    return "official";
  }
  if (isWeak(input)) {
    return "low";
  }
  const validDoc = hasValidFiscalDoc(input);
  const photoMatches = input.photoReading === "match";
  if (DEALER_ATTESTORS.has(input.attestor)) {
    return validDoc && photoMatches ? "high" : "medium";
  }
  if (WORKSHOP_ATTESTORS.has(input.attestor) && validDoc) {
    return "medium";
  }
  // Nota informada mas ainda não conferida, ou atestador fora da tabela.
  return "low";
}

/** Positivo quando `a` merece mais crédito que `b`; zero quando empatam. */
export function compareTrust(a: TrustLevel, b: TrustLevel): number {
  return TRUST_ORDER.indexOf(a) - TRUST_ORDER.indexOf(b);
}
