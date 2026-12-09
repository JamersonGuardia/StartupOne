import type { IntegrityIssue } from "@/domain/integrity";
import { formatDateBR, formatInstantBR } from "@/lib/format";

interface HistoryNoticesProps {
  issues: IntegrityIssue[];
}

/** Domínio devolve dados estruturados; o texto em português nasce aqui. */
function describe(issue: IntegrityIssue): string {
  switch (issue.type) {
    case "future_service_date":
      return `Um registro declara serviço em ${formatDateBR(
        issue.serviceDate,
      )}, data posterior ao próprio registro (${formatInstantBR(
        issue.recordedAt,
      )}).`;
    case "backdated_event":
      return `Serviço declarado em ${formatDateBR(
        issue.serviceDate,
      )} só entrou no histórico em ${formatInstantBR(issue.recordedAt)} — ${
        issue.delayDays
      } dias depois.`;
    case "history_gap":
      return `${issue.gapMonths} meses sem nenhum registro, entre ${formatDateBR(
        issue.previousDate,
      )} e ${formatDateBR(issue.currentDate)}.`;
    case "declared_correction":
      return `Um registro foi corrigido por quem o gravou. Motivo declarado: “${issue.reason}”. O original continua no histórico.`;
  }
}

const NOTICE_LABEL: Record<IntegrityIssue["type"], string> = {
  future_service_date: "Atenção",
  backdated_event: "Atenção",
  history_gap: "Lacuna",
  declared_correction: "Correção",
};

export function HistoryNotices({ issues }: HistoryNoticesProps) {
  if (issues.length === 0) {
    return null;
  }

  return (
    <section className="card p-5">
      <h2 className="section-title">Observações sobre o histórico</h2>
      <ul className="mt-3 space-y-2.5">
        {issues.map((issue, index) => (
          <li
            key={`${issue.type}-${issue.eventId}-${index}`}
            className="flex items-start gap-3 text-sm"
          >
            <span
              className={`mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${
                issue.severity === "alert"
                  ? "bg-amber-100 text-amber-800"
                  : "bg-slate-100 text-slate-600"
              }`}
            >
              {NOTICE_LABEL[issue.type]}
            </span>
            <span className="text-slate-700">{describe(issue)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500">
        Lacunas não indicam fraude: significam que não há informação naquele
        período. Ausência de registro não é atestado de bom estado.
      </p>
    </section>
  );
}
