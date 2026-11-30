import type { AttestorType, ServiceItem, ServiceType } from "@/domain/types";

/** Helpers de apresentação em pt-BR. Sem regra de negócio aqui. */

// timeZone UTC: as datas do domínio são "YYYY-MM-DD" sem hora; formatar no
// fuso local deslocaria o dia para trás em UTC-3.
const dateFormatter = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "long",
  timeZone: "UTC",
});

const numberFormatter = new Intl.NumberFormat("pt-BR");

export function formatDateBR(isoDate: string): string {
  return dateFormatter.format(new Date(`${isoDate}T00:00:00Z`));
}

// Carimbos de entrada são instantes: o dia exibido é o do calendário de
// Brasília, seja qual for o offset em que a fonte devolveu o valor.
const instantFormatter = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "long",
  timeZone: "America/Sao_Paulo",
});

export function formatInstantBR(isoInstant: string): string {
  return instantFormatter.format(new Date(isoInstant));
}

export function formatKm(km: number): string {
  return `${numberFormatter.format(km)} km`;
}

/**
 * Máscara do VIN: identificador sensível, só os 4 últimos dígitos visíveis.
 * Prefixo curto de propósito — a máscara comunica o ocultamento sem sugerir
 * o comprimento real nem estourar o card.
 */
export function maskVin(vin: string): string {
  return `••••••${vin.slice(-4)}`;
}

export function formatCnpj(cnpj: string): string {
  return cnpj.replace(
    /^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/,
    "$1.$2.$3/$4-$5",
  );
}

/**
 * Chave da NF-e mascarada: mostra início e fim para conferência sem publicar
 * o identificador fiscal completo de terceiros (ver SECURITY.md).
 */
export function maskNfeKey(key: string): string {
  return `${key.slice(0, 6)}…${key.slice(-6)}`;
}

export const ATTESTOR_LABELS: Record<AttestorType, string> = {
  dealership: "Concessionária",
  authorized_service: "Rede autorizada",
  independent_workshop: "Oficina independente",
  inspection: "Vistoria",
  registry: "Órgão de registro",
  reseller: "Loja de seminovos",
  owner: "Proprietário",
};

export const SERVICE_ITEM_LABELS: Record<ServiceItem, string> = {
  oil_and_filter: "Óleo e filtro",
  air_filter: "Filtro de ar",
  spark_plugs: "Velas",
  timing_belt: "Correia dentada",
  brake_pads: "Pastilhas de freio",
  brake_fluid: "Fluido de freio",
  coolant: "Fluido de arrefecimento",
  battery: "Bateria",
  clutch: "Embreagem",
  shock_absorbers: "Amortecedores",
  tires: "Pneus",
  alignment: "Alinhamento e balanceamento",
};

export const SERVICE_TYPE_LABELS: Record<ServiceType, string> = {
  initial_registration: "Registro inicial",
  ownership_transfer: "Transferência de propriedade",
  scheduled_maintenance: "Revisão programada",
  oil_change: "Troca de óleo",
  brakes: "Freios",
  tires: "Pneus",
  suspension: "Suspensão",
  electrical: "Sistema elétrico",
  other: "Outro serviço",
};
