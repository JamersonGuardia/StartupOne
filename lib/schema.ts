import { z } from "zod";
import { isValidPlate, isValidVin } from "@/domain/plate";
import type { VehicleHistory } from "@/domain/types";

/**
 * Fronteira de validação: TODO dado externo (fixtures hoje, respostas
 * on-chain amanhã) passa por estes schemas antes de virar tipo do domínio.
 * O domínio permanece livre de Zod; os schemas reutilizam seus validadores.
 */

const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "data deve estar no formato YYYY-MM-DD");

// Carimbo de entrada: instante completo com offset explícito. Sem offset o
// mesmo texto valeria horas diferentes conforme o fuso de quem lê.
const isoInstantSchema = z.iso.datetime({ offset: true });

export const serviceItemSchema = z.enum([
  "oil_and_filter",
  "air_filter",
  "spark_plugs",
  "timing_belt",
  "brake_pads",
  "brake_fluid",
  "coolant",
  "battery",
  "clutch",
  "shock_absorbers",
  "tires",
  "alignment",
]);

const serviceEvidenceSchema = z.object({
  fiscalDocKind: z.enum(["nfe", "nfse"]),
  fiscalDocKey: z.string().regex(/^(\d{44}|\d{50})$/),
  emitterCnpj: z.string().regex(/^\d{14}$/).nullable(),
  cnpjMismatch: z.boolean(),
  photoHash: z.string().regex(/^[a-f0-9]{64}$/),
  photoReading: z.enum(["match", "mismatch", "unreadable"]).optional(),
});

export const vehicleEventSchema = z.object({
  id: z.string().min(1),
  date: isoDateSchema,
  recordedAt: isoInstantSchema,
  odometerKm: z.number().int().min(0),
  workshop: z.string().min(1),
  attestor: z.enum([
    "dealership",
    "authorized_service",
    "independent_workshop",
    "inspection",
    "registry",
    "reseller",
    "owner",
  ]),
  serviceType: z.enum([
    "initial_registration",
    "ownership_transfer",
    "scheduled_maintenance",
    "oil_change",
    "brakes",
    "tires",
    "suspension",
    "electrical",
    "other",
  ]),
  description: z.string(),
  items: z.array(serviceItemSchema).optional(),
  nextServiceKm: z.number().int().min(0).optional(),
  evidence: serviceEvidenceSchema.optional(),
  correctsEventId: z.string().min(1).optional(),
  correctionReason: z.string().optional(),
});

export const vehicleSchema = z.object({
  vin: z.string().refine(isValidVin, "VIN inválido"),
  plate: z.string().refine(isValidPlate, "placa inválida"),
  make: z.string().min(1),
  model: z.string().min(1),
  modelYear: z.number().int().min(1980).max(2100),
  color: z.string().min(1),
});

export const recallNoticeSchema = z.object({
  id: z.string().min(1),
  code: z.string().min(1),
  announcedAt: isoDateSchema,
  system: z.string().min(1),
  description: z.string(),
  status: z.enum(["pending", "resolved"]),
  resolvedByRecordId: z.string().min(1).optional(),
});

export const vehicleHistorySchema = z.object({
  vehicle: vehicleSchema,
  events: z.array(vehicleEventSchema).min(1),
  recalls: z.array(recallNoticeSchema),
});

/**
 * Formato dos arquivos de `data/vehicles`. A versão 2 trocou `records` por
 * `events` e passou `recordedAt` a instante completo. A versão é do arquivo,
 * não do domínio: um fixture antigo é recusado inteiro em vez de ser lido pela
 * metade.
 */
export const FIXTURE_SCHEMA_VERSION = 2;

export const vehicleFixtureSchema = vehicleHistorySchema.extend({
  schemaVersion: z.literal(FIXTURE_SCHEMA_VERSION),
});

// Garantia em tempo de compilação de que o schema produz exatamente o tipo
// do domínio — se um dos lados mudar, o build quebra aqui.
type SchemaOutput = z.infer<typeof vehicleHistorySchema>;
const _assertSchemaMatchesDomain: VehicleHistory extends SchemaOutput
  ? SchemaOutput extends VehicleHistory
    ? true
    : never
  : never = true;
void _assertSchemaMatchesDomain;

// Métricas-norte (spec §11): schemas em arquivo próprio pelo limite de tamanho.
export { northStarMetricsSchema, weeklyOrgEventsSchema } from "./metricsSchema";

/**
 * Linha devolvida pela RPC `get_listing_by_token`. Só o que a página pública
 * mostra; preço pedido vem nulo quando o anúncio já foi vendido.
 */
export const publicListingRowSchema = z.object({
  vin: z.string().refine(isValidVin, "VIN inválido"),
  plate: z.string().refine(isValidPlate, "placa inválida"),
  status: z.enum(["active", "sold"]),
  asking_price: z.number().positive().nullable(),
  dealer_name: z.string().min(1),
  dealer_city: z.string(),
  dealer_state: z.string(),
});
