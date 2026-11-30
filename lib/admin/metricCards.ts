import {
  aboveTarget,
  belowTarget,
  weeklyWithoutDrop,
  type NorthStarMetrics,
  type TargetStatus,
  type WeeklyOrgEvents,
} from "@/domain/metrics";

/** Um cartão da tela de métricas: valor já formatado em pt-BR. */
export interface MetricCardData {
  title: string;
  value: string;
  target: string;
  status: TargetStatus;
  note?: string;
}

const decimal = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
const percent = new Intl.NumberFormat("pt-BR", {
  style: "percent",
  maximumFractionDigits: 1,
});

export function formatDecimal(value: number | null): string {
  return value === null ? "—" : decimal.format(value);
}

export function formatPercent(value: number | null): string {
  return value === null ? "—" : percent.format(value);
}

export function buildMetricCards(
  m: NorthStarMetrics,
  weekly: WeeklyOrgEvents[],
): MetricCardData[] {
  return [
    {
      title: "Leituras por veículo por ano",
      value: formatDecimal(m.readingsPerVehicleYear),
      target: "Média acima de 2",
      status: aboveTarget(m.readingsPerVehicleYear, 2),
      note: `${decimal.format(m.activeListings)} carros anunciados ativos.`,
    },
    {
      title: "Frota anunciada com 2 ou mais leituras",
      value: formatPercent(m.fleetShareTwoPlus),
      target: "Acima de 60%",
      status: aboveTarget(m.fleetShareTwoPlus, 0.6),
    },
    {
      title: "Eventos por semana por organização",
      value: `${decimal.format(weekly.reduce((t, r) => t + r.events, 0))} nas últimas 8 semanas`,
      target: "Sem queda por 8 semanas",
      status: weeklyWithoutDrop(weekly),
      note: "Detalhe por organização na tabela abaixo.",
    },
    {
      title: "Mediana de tempo por registro",
      value:
        m.medianRegistrationSeconds === null
          ? "—"
          : `${decimal.format(m.medianRegistrationSeconds)} s`,
      target: "Abaixo de 60 s",
      status: belowTarget(m.medianRegistrationSeconds, 60),
      note: "Aguardando C9: o app ainda não grava o início do fluxo.",
    },
    {
      title: "Eventos por canal não manual",
      value: formatPercent(m.nonAppShare),
      target: "Acima de 30%",
      status: aboveTarget(m.nonAppShare, 0.3),
      note: "Exclui o histórico de demonstração (seed).",
    },
    {
      title: "Consultas por carro anunciado",
      value: formatDecimal(m.viewsPerListing),
      target: "Acima de 3",
      status: aboveTarget(m.viewsPerListing, 3),
    },
    {
      title: "Revendas pagando",
      value: "Manual",
      target: "Ao menos 1",
      status: "manual",
      note: "No piloto, a cobrança é acompanhada fora do sistema.",
    },
  ];
}
