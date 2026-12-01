import { z } from "zod";
import type { NorthStarMetrics, SaleGroup, WeeklyOrgEvents } from "@/domain/metrics";

/**
 * Fronteira das métricas: o JSON das RPCs `admin_metrics` e
 * `admin_weekly_events_by_org` é validado aqui antes de virar tipo do domínio.
 */
const fraction = z.number().min(0).max(1).nullable();
const nonNegative = z.number().min(0).nullable();

const saleGroupSchema = z
  .object({
    count: z.number().int().min(0),
    avg_days: nonNegative,
    avg_price_ratio: nonNegative,
  })
  .transform(
    (g): SaleGroup => ({ count: g.count, avgDays: g.avg_days, avgPriceRatio: g.avg_price_ratio }),
  );

export const northStarMetricsSchema = z
  .object({
    active_listings: z.number().int().min(0),
    readings_per_vehicle_year: nonNegative,
    fleet_share_two_plus: fraction,
    non_app_share: fraction,
    views_per_listing: nonNegative,
    median_registration_seconds: nonNegative,
    sales: z
      .object({
        with_history: saleGroupSchema.optional(),
        without_history: saleGroupSchema.optional(),
      })
      .nullable(),
  })
  .transform(
    (m): NorthStarMetrics => ({
      activeListings: m.active_listings,
      readingsPerVehicleYear: m.readings_per_vehicle_year,
      fleetShareTwoPlus: m.fleet_share_two_plus,
      nonAppShare: m.non_app_share,
      viewsPerListing: m.views_per_listing,
      medianRegistrationSeconds: m.median_registration_seconds,
      sales: {
        withHistory: m.sales?.with_history ?? null,
        withoutHistory: m.sales?.without_history ?? null,
      },
    }),
  );

export const weeklyOrgEventsSchema = z
  .array(
    z.object({
      org_id: z.uuid(),
      org_name: z.string(),
      week_start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      events: z.number().int().min(0),
    }),
  )
  .transform((rows): WeeklyOrgEvents[] =>
    rows.map((r) => ({
      orgId: r.org_id,
      orgName: r.org_name,
      weekStart: r.week_start,
      events: r.events,
    })),
  );
