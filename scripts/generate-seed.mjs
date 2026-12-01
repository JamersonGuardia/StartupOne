// Gera supabase/seed.sql a partir de data/vehicles/*.json (spec §4).
//
//   node scripts/generate-seed.mjs           grava supabase/seed.sql
//   node scripts/generate-seed.mjs --check   falha se o seed estiver desatualizado
//
// Os fixtures são a fonte única: banco e fixtures produzem o mesmo
// VehicleHistory. Ids de evento viram uuid determinístico (o mesmo fixture
// gera sempre o mesmo seed). Todos os dados são fictícios: sem PII.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dirname, "..");
const FIXTURE_DIR = join(ROOT, "data", "vehicles");
const OUTPUT = join(ROOT, "supabase", "seed.sql");
const SCHEMA_VERSION = 2;

/** Organizações de demonstração, com CNPJ fictício. */
const DEMO_ORGS = [
  ["platform", null, "Lastro", "Lastro", null, "", ""],
  ["workshop", "independent_workshop", "Oficina Demonstração Ltda", "Oficina Demonstração", "11222333000181", "Americana", "SP"],
  ["dealer", "reseller", "Revenda Demonstração Ltda", "Revenda Demonstração", "44555666000172", "Americana", "SP"],
];

const NON_SERVICE = new Set(["initial_registration", "ownership_transfer"]);

function eventUuid(fixtureId) {
  const hex = createHash("sha256").update(`lastro:event:${fixtureId}`).digest("hex");
  const variant = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

const text = (value) => `'${String(value).replaceAll("'", "''")}'`;
const nullable = (value, format = text) => (value === undefined || value === null ? "null" : format(value));
const textArray = (items) =>
  items.length === 0 ? "'{}'::text[]" : `array[${items.map(text).join(", ")}]::text[]`;

function eventRow(vin, event) {
  const isService = !NON_SERVICE.has(event.serviceType);
  return `(${[
    text(eventUuid(event.id)),
    text(vin),
    text(isService ? "service" : event.serviceType),
    isService ? text(event.serviceType) : "null",
    text(event.date),
    text(event.recordedAt),
    String(event.odometerKm),
    text(event.attestor),
    text(event.workshop),
    "'seed'",
    text(event.description),
    textArray(event.items ?? []),
    nullable(event.nextServiceKm, String),
  ].join(", ")})`;
}

function vehicleBlock(history) {
  const { vehicle, events, recalls } = history;
  const lines = [
    `-- ${vehicle.make} ${vehicle.model} (${vehicle.plate})`,
    "insert into public.vehicles (vin, plate, make, model, model_year, color) values",
    `  (${[vehicle.vin, vehicle.plate, vehicle.make, vehicle.model].map(text).join(", ")}, ${vehicle.modelYear}, ${text(vehicle.color)});`,
    "",
    "insert into public.vehicle_events (id, vin, event_type, service_type, service_date, recorded_at, odometer_km, attestor_type, attestor_name, source_channel, description, service_items, next_service_km) values",
    events.map((event) => `  ${eventRow(vehicle.vin, event)}`).join(",\n") + ";",
  ];
  if (recalls.length > 0) {
    lines.push(
      "",
      "insert into public.recalls (id, vin, code, announced_at, system, description, status, resolved_by_event_id) values",
      recalls
        .map((r) => `  (${[r.id, vehicle.vin, r.code, r.announcedAt, r.system, r.description, r.status].map(text).join(", ")}, ${r.resolvedByRecordId === undefined ? "null" : text(eventUuid(r.resolvedByRecordId))})`)
        .join(",\n") + ";",
    );
  }
  return lines.join("\n");
}

function loadFixtures() {
  return readdirSync(FIXTURE_DIR)
    .filter((name) => name.endsWith(".json"))
    .sort()
    .map((name) => {
      const fixture = JSON.parse(readFileSync(join(FIXTURE_DIR, name), "utf8"));
      if (fixture.schemaVersion !== SCHEMA_VERSION) {
        throw new Error(`${name}: schemaVersion ${fixture.schemaVersion}, esperado ${SCHEMA_VERSION}`);
      }
      return fixture;
    });
}

function orgBlock() {
  return [
    "insert into public.organizations (kind, attestor_type, legal_name, display_name, cnpj, city, state, status) values",
    DEMO_ORGS.map(([kind, type, legal, display, cnpj, city, state]) =>
      `  (${[kind].map(text)}, ${nullable(type)}, ${[legal, display].map(text).join(", ")}, ${nullable(cnpj)}, ${text(city)}, ${text(state)}, 'active')`,
    ).join(",\n") + ";",
  ].join("\n");
}

const sql = [
  "-- GERADO por scripts/generate-seed.mjs a partir de data/vehicles/*.json.",
  "-- Não editar à mão. Dados fictícios: sem PII.",
  "",
  orgBlock(),
  "",
  ...loadFixtures().map(vehicleBlock).flatMap((block) => [block, ""]),
].join("\n");

if (process.argv.includes("--check")) {
  const current = existsSync(OUTPUT) ? readFileSync(OUTPUT, "utf8") : "";
  if (current.replaceAll("\r\n", "\n") !== sql) {
    console.error("supabase/seed.sql desatualizado: rode node scripts/generate-seed.mjs");
    process.exit(1);
  }
  console.log("seed em dia com os fixtures");
} else {
  writeFileSync(OUTPUT, sql);
  console.log(`seed gerado em ${OUTPUT}`);
}
