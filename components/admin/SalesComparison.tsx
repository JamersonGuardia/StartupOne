import { salesDifference, type NorthStarMetrics, type SaleGroup } from "@/domain/metrics";
import { formatDecimal, formatPercent } from "@/lib/admin/metricCards";
import { MetricStatusBadge } from "./MetricCard";

function Row({ label, group }: { label: string; group: SaleGroup | null }) {
  return (
    <tr className="border-b border-slate-100">
      <th scope="row" className="py-2 pr-4 text-left font-medium text-slate-900">{label}</th>
      <td className="px-2 py-2 text-right tabular-nums">{formatDecimal(group?.count ?? 0)}</td>
      <td className="px-2 py-2 text-right tabular-nums">{formatDecimal(group?.avgDays ?? null)}</td>
      <td className="px-2 py-2 text-right tabular-nums">
        {formatPercent(group?.avgPriceRatio ?? null)}
      </td>
    </tr>
  );
}

/** Tempo e preço de venda com e sem histórico (2 ou mais leituras até a venda). */
export function SalesComparison({ sales }: { sales: NorthStarMetrics["sales"] }) {
  return (
    <div className="card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-700">
          Tempo e preço de venda com e sem histórico
        </h2>
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <span>Meta em 90 dias: diferença mensurável</span>
          <MetricStatusBadge status={salesDifference(sales)} />
        </div>
      </div>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-sm">
          <caption className="sr-only">
            Vendas com histórico comparadas às vendas sem histórico
          </caption>
          <thead>
            <tr className="border-b border-slate-200 text-slate-600">
              <th scope="col" className="py-2 pr-4 text-left font-semibold">Grupo</th>
              <th scope="col" className="px-2 py-2 text-right font-semibold">Vendas</th>
              <th scope="col" className="px-2 py-2 text-right font-semibold">Dias até vender</th>
              <th scope="col" className="px-2 py-2 text-right font-semibold">
                Preço vendido / anunciado
              </th>
            </tr>
          </thead>
          <tbody>
            <Row label="Com histórico" group={sales.withHistory} />
            <Row label="Sem histórico" group={sales.withoutHistory} />
          </tbody>
        </table>
      </div>
    </div>
  );
}
