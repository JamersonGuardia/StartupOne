import { seriesByOrganization, type WeeklyOrgEvents } from "@/domain/metrics";

const dayMonth = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  timeZone: "America/Sao_Paulo",
});
const integer = new Intl.NumberFormat("pt-BR");

/** A semana chega como data civil; meio-dia em Brasília evita virar o dia. */
function weekLabel(weekStart: string): string {
  return dayMonth.format(new Date(`${weekStart}T12:00:00-03:00`));
}

export function WeeklyEventsTable({ rows }: { rows: WeeklyOrgEvents[] }) {
  const series = [...seriesByOrganization(rows).values()];
  if (series.length === 0) {
    return <p className="text-sm text-slate-600">Nenhuma organização ativa ainda.</p>;
  }
  const weeks = series[0].map((row) => row.weekStart);

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-max text-sm">
        <caption className="sr-only">
          Eventos gravados por organização em cada semana, começando na segunda-feira
        </caption>
        <thead>
          <tr className="border-b border-slate-200 text-left text-slate-600">
            <th scope="col" className="py-2 pr-4 font-semibold">Organização</th>
            {weeks.map((week) => (
              <th key={week} scope="col" className="px-2 py-2 text-right font-semibold">
                {weekLabel(week)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {series.map((list) => (
            <tr key={list[0].orgId} className="border-b border-slate-100">
              <th scope="row" className="py-2 pr-4 text-left font-medium text-slate-900">
                {list[0].orgName}
              </th>
              {list.map((row) => (
                <td key={row.weekStart} className="px-2 py-2 text-right tabular-nums">
                  {integer.format(row.events)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
