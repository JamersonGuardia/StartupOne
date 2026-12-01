import { describe, expect, it } from "vitest";
import {
  aboveTarget,
  belowTarget,
  salesDifference,
  weeklyWithoutDrop,
  type WeeklyOrgEvents,
} from "@/domain/metrics";
import { northStarMetricsSchema, weeklyOrgEventsSchema } from "@/lib/schema";

const ORG = "00000000-0000-4000-8000-0000000000b2";
const week = (weekStart: string, events: number): WeeklyOrgEvents => ({
  orgId: ORG,
  orgName: "Oficina",
  weekStart,
  events,
});

describe("metas", () => {
  it("avalia piso, teto e ausência de dado", () => {
    expect(aboveTarget(2.5, 2)).toBe("met");
    expect(aboveTarget(2, 2)).toBe("not_met");
    expect(aboveTarget(null, 2)).toBe("no_data");
    expect(belowTarget(45, 60)).toBe("met");
    expect(belowTarget(null, 60)).toBe("no_data");
  });

  it("acusa queda semanal mesmo fora de ordem", () => {
    expect(weeklyWithoutDrop([week("2026-11-16", 3), week("2026-11-09", 2)])).toBe("met");
    expect(weeklyWithoutDrop([week("2026-11-16", 1), week("2026-11-09", 2)])).toBe("not_met");
    expect(weeklyWithoutDrop([])).toBe("no_data");
  });

  it("exige os dois grupos para comparar vendas", () => {
    const g = { count: 1, avgDays: 10, avgPriceRatio: 0.95 };
    expect(salesDifference({ withHistory: g, withoutHistory: null })).toBe("no_data");
    expect(salesDifference({ withHistory: g, withoutHistory: { ...g, avgDays: 20 } })).toBe("met");
    expect(salesDifference({ withHistory: g, withoutHistory: g })).toBe("not_met");
  });
});

describe("schemas das métricas", () => {
  it("mapeia o JSON da RPC para o domínio", () => {
    const parsed = northStarMetricsSchema.parse({
      active_listings: 2,
      readings_per_vehicle_year: 1.25,
      fleet_share_two_plus: 0.5,
      non_app_share: null,
      views_per_listing: 2,
      median_registration_seconds: null,
      sales: { with_history: { count: 1, avg_days: 10, avg_price_ratio: 0.95 } },
    });
    expect(parsed.readingsPerVehicleYear).toBe(1.25);
    expect(parsed.sales.withHistory?.avgPriceRatio).toBe(0.95);
    expect(parsed.sales.withoutHistory).toBeNull();
  });

  it("recusa fração fora de 0 a 1 e semana malformada", () => {
    expect(() =>
      northStarMetricsSchema.parse({
        active_listings: 0,
        readings_per_vehicle_year: null,
        fleet_share_two_plus: 1.5,
        non_app_share: null,
        views_per_listing: null,
        median_registration_seconds: null,
        sales: null,
      }),
    ).toThrow();
    expect(() =>
      weeklyOrgEventsSchema.parse([{ org_id: ORG, org_name: "X", week_start: "16/11", events: 1 }]),
    ).toThrow();
  });
});
