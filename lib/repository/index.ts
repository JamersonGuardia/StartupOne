import type { SupabaseClient } from "@supabase/supabase-js";
import type { VehicleRepository } from "./VehicleRepository";
import type { EventWriter } from "./EventWriter";
import type { PhotoStorage } from "./PhotoStorage";
import { SupabasePhotoStorage } from "./SupabasePhotoStorage";
import { FixtureVehicleRepository } from "./FixtureVehicleRepository";
import { SupabaseVehicleRepository } from "./SupabaseVehicleRepository";
import { SupabaseEventWriter } from "./SupabaseEventWriter";
import type { OrganizationEventsReader } from "./OrganizationEventsReader";
import { SupabaseOrganizationEventsReader } from "./SupabaseOrganizationEventsReader";
import type { FiscalDocValidator } from "./FiscalDocValidator";
import { OfflineFiscalDocValidator } from "./OfflineFiscalDocValidator";
import type { RiskBureau } from "./RiskBureau";
import type { MetricsReader } from "./MetricsReader";
import { SupabaseMetricsReader } from "./SupabaseMetricsReader";
import type { ApiGateway } from "./ApiGateway";
import { SupabaseApiGateway } from "./SupabaseApiGateway";
import { OfflineApiGateway } from "./OfflineApiGateway";
import type { RateLimiter } from "./RateLimiter";
import { NoopRateLimiter } from "./NoopRateLimiter";
import { FixtureRiskBureau } from "./FixtureRiskBureau";
import { TesseractOdometerReader } from "@/lib/odometer/OdometerReader";
import { ClaudeOdometerReader } from "@/lib/odometer/ClaudeOdometerReader";
import { CascadeOdometerReader } from "@/lib/odometer/CascadeOdometerReader";
import type { ListingRepository } from "./ListingRepository";
import { SupabaseListingRepository } from "./SupabaseListingRepository";
import type { ReportViewRecorder } from "./ReportViewRecorder";
import { SupabaseReportViewRecorder } from "./SupabaseReportViewRecorder";
import type { RenaveImporter } from "./RenaveImporter";
import { CanonicalRenaveImporter } from "./CanonicalRenaveImporter";

// ── PONTO DE COMPOSIÇÃO ─────────────────────────────────────────────────
// O ÚNICO lugar do sistema que decide qual implementação de
// VehicleRepository alimenta o app. Nenhum arquivo em app/, components/ ou
// domain/ importa uma implementação concreta.
//
// Hoje: Supabase quando há credenciais no ambiente; fixtures locais caso
// contrário — assim `git clone && npm run dev` funciona sem nenhum segredo.
//
// Amanhã (fase on-chain): implementar OnChainVehicleRepository lendo a chain
// via viem, validando com os MESMOS schemas de lib/schema.ts, e acrescentar
// o caso aqui. A UI continua intacta. Detalhes em ARCHITECTURE.md.

const url = process.env.SUPABASE_URL;
const anonKey = process.env.SUPABASE_ANON_KEY;

export const vehicleRepository: VehicleRepository =
  url !== undefined && url !== "" && anonKey !== undefined && anonKey !== ""
    ? new SupabaseVehicleRepository(url, anonKey)
    : new FixtureVehicleRepository();

/** Qual fonte está ativa — exibido no rodapé para deixar a costura visível. */
export const activeDataSource: "supabase" | "fixtures" =
  url !== undefined && url !== "" && anonKey !== undefined && anonKey !== ""
    ? "supabase"
    : "fixtures";

// A ESCRITA tem sua própria costura. Diferente da leitura, ela não pode ser
// um singleton: cada gravação usa a sessão da oficina autenticada naquela
// requisição. Quando a escrita on-chain existir, é esta função que passa a
// devolver a outra implementação.
export function createEventWriter(client: SupabaseClient): EventWriter {
  return new SupabaseEventWriter(client);
}

/** Fotos do odômetro: também por requisição, com a sessão do membro. */
export function createPhotoStorage(client: SupabaseClient): PhotoStorage {
  return new SupabasePhotoStorage(client);
}

// Costuras sem estado por requisição: uma instância serve o processo todo.
// Trocar de implementação (consulta online da nota, leitor por LLM, bureau
// real) é mudar uma linha aqui; a tela não percebe.
export const fiscalDocValidator: FiscalDocValidator =
  new OfflineFiscalDocValidator();
// Cascata de OCR (A11): Tesseract sempre; o leitor de visão só existe com
// ANTHROPIC_API_KEY no servidor e só é chamado com leitura local fraca.
const visionKey = process.env.ANTHROPIC_API_KEY;
export const odometerReader = new CascadeOdometerReader(
  new TesseractOdometerReader(),
  visionKey !== undefined && visionKey !== ""
    ? new ClaudeOdometerReader(visionKey)
    : null,
);
export const riskBureau: RiskBureau = new FixtureRiskBureau();

// API v1: a ponte com o banco usa a chave publicável, sem sessão; o limite
// por chave é no-op até a primeira chave externa (aí entra o Upstash).
export const apiGateway: ApiGateway =
  url !== undefined && url !== "" && anonKey !== undefined && anonKey !== ""
    ? new SupabaseApiGateway(url, anonKey)
    : new OfflineApiGateway();
export const apiRateLimiter: RateLimiter = new NoopRateLimiter();

// Anúncio pelo link e contagem de visualizações. Sem Supabase (fixtures)
// não há anúncio nem onde contar: as duas costuras viram no-op.
const hasSupabase =
  url !== undefined && url !== "" && anonKey !== undefined && anonKey !== "";
export const listingRepository: ListingRepository = hasSupabase
  ? new SupabaseListingRepository(url, anonKey)
  : { findByShareToken: async () => null };
export const reportViewRecorder: ReportViewRecorder = hasSupabase
  ? new SupabaseReportViewRecorder(url, anonKey)
  : { record: () => undefined };

/** Leitura dos eventos da própria organização — também por requisição. */
export function createOrganizationEventsReader(
  client: SupabaseClient,
): OrganizationEventsReader {
  return new SupabaseOrganizationEventsReader(client);
}

/** Métricas-norte: por requisição, com a sessão do admin da plataforma. */
export function createMetricsReader(client: SupabaseClient): MetricsReader {
  return new SupabaseMetricsReader(client);
}

export type { MetricsReader } from "./MetricsReader";
/** Importação RENAVE da revenda: hoje o formato canônico Lastro (CSV). */
export const renaveImporter: RenaveImporter = new CanonicalRenaveImporter();

export type { VehicleRepository } from "./VehicleRepository";
export type { RenaveImporter, RenaveImportResult } from "./RenaveImporter";
export type {
  EventWriter,
  NewServiceEventInput,
  RecordEventResult,
} from "./EventWriter";
export type {
  OrganizationEventsReader,
  OrganizationEventSummary,
} from "./OrganizationEventsReader";
export type {
  FiscalDocStatus,
  FiscalDocValidation,
  FiscalDocValidator,
} from "./FiscalDocValidator";
export type { RiskBureau } from "./RiskBureau";
export type { ListingRepository, PublicListing } from "./ListingRepository";
export { isShareToken } from "./ListingRepository";
export type { ReportViewRecorder, ReportViewVia } from "./ReportViewRecorder";
export type { OdometerReader } from "@/lib/odometer/OdometerReader";
export type { PhotoStorage, StoredPhotoCheck } from "./PhotoStorage";
export type { ApiGateway, VerifiedApiKey } from "./ApiGateway";
export type { RateLimiter, RateLimitDecision } from "./RateLimiter";
