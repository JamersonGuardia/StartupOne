import { connection } from "next/server";
import { MetricCard } from "@/components/admin/MetricCard";
import { SalesComparison } from "@/components/admin/SalesComparison";
import { WeeklyEventsTable } from "@/components/admin/WeeklyEventsTable";
import { buildMetricCards } from "@/lib/admin/metricCards";
import { requirePlatformAdmin } from "@/lib/oficina/guard";
import { createMetricsReader } from "@/lib/repository";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata = { title: "Métricas — Lastro" };

const WEEKS = 8;

export default async function MetricasPage() {
  // Sempre por requisição: a decisão de acesso nunca vai para um HTML estático.
  await connection();
  await requirePlatformAdmin();

  const reader = createMetricsReader(await createSupabaseServerClient());
  const [metrics, weekly] = await Promise.all([
    reader.northStar(),
    reader.weeklyEventsByOrganization(WEEKS),
  ]);
  const cards = buildMetricCards(metrics, weekly);

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="text-2xl font-bold tracking-tight text-slate-950">Métricas-norte</h1>
      <p className="mt-1 text-sm text-slate-600">
        Lidas do banco a cada acesso. Semanas e datas no horário de Brasília.
      </p>

      <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((card) => (
          <MetricCard key={card.title} card={card} />
        ))}
      </ul>

      <section className="card mt-6 p-5" aria-labelledby="semanas">
        <h2 id="semanas" className="mb-3 text-sm font-semibold text-slate-700">
          Eventos por semana por organização (últimas {WEEKS} semanas)
        </h2>
        <WeeklyEventsTable rows={weekly} />
      </section>

      <div className="mt-6">
        <SalesComparison sales={metrics.sales} />
      </div>
    </div>
  );
}
