import type { TargetStatus } from "@/domain/metrics";
import type { MetricCardData } from "@/lib/admin/metricCards";

const STATUS: Record<TargetStatus, { label: string; className: string }> = {
  met: { label: "Meta atingida", className: "bg-emerald-100 text-emerald-800" },
  not_met: { label: "Abaixo da meta", className: "bg-amber-100 text-amber-900" },
  no_data: { label: "Sem dados", className: "bg-slate-100 text-slate-700" },
  manual: { label: "Acompanhamento manual", className: "bg-slate-100 text-slate-700" },
};

export function MetricStatusBadge({ status }: { status: TargetStatus }) {
  const { label, className } = STATUS[status];
  return (
    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${className}`}>
      {label}
    </span>
  );
}

export function MetricCard({ card }: { card: MetricCardData }) {
  return (
    <li className="card flex flex-col gap-2 p-5">
      <h2 className="text-sm font-semibold text-slate-700">{card.title}</h2>
      <p className="text-2xl font-bold tracking-tight text-slate-950">{card.value}</p>
      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
        <span>Meta em 90 dias: {card.target}</span>
        <MetricStatusBadge status={card.status} />
      </div>
      {card.note !== undefined && <p className="text-xs text-slate-500">{card.note}</p>}
    </li>
  );
}
