import type { SupabaseClient } from "@supabase/supabase-js";
import type { NorthStarMetrics, WeeklyOrgEvents } from "@/domain/metrics";
import { northStarMetricsSchema, weeklyOrgEventsSchema } from "@/lib/schema";
import type { MetricsReader } from "./MetricsReader";

/** Chama as RPCs com a sessão do membro; nada de chave que ignore RLS. */
export class SupabaseMetricsReader implements MetricsReader {
  constructor(private readonly client: SupabaseClient) {}

  async northStar(): Promise<NorthStarMetrics> {
    const { data, error } = await this.client.rpc("admin_metrics");
    if (error !== null) {
      throw new Error("Falha ao ler as métricas.");
    }
    return northStarMetricsSchema.parse(data);
  }

  async weeklyEventsByOrganization(weeks: number): Promise<WeeklyOrgEvents[]> {
    const { data, error } = await this.client.rpc("admin_weekly_events_by_org", {
      p_weeks: weeks,
    });
    if (error !== null) {
      throw new Error("Falha ao ler os eventos por semana.");
    }
    return weeklyOrgEventsSchema.parse(data);
  }
}
