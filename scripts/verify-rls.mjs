// Prova, contra um banco real (staging ou local), as regras do livro com
// sessões de verdade, pela mesma API pública que o app usa (spec §13).
//
//   node --env-file=.env.staging scripts/verify-rls.mjs
//
// Variáveis: SUPABASE_URL, SUPABASE_ANON_KEY (chave publicável) e duas contas
// de teste de organizações DIFERENTES, já com o aplicativo autenticador:
// VERIFY_RLS_A_EMAIL/_PASSWORD/_TOTP e VERIFY_RLS_B_EMAIL/_PASSWORD/_TOTP.
// Opcional: VERIFY_RLS_VIN (padrão: o veículo limpo do seed).
//
// NUNCA rodar contra produção: o livro é append-only e cada execução deixa
// um evento de teste para sempre.
import { createHash, randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { totp } from "./lib/totp.mjs";

const env = (name, fallback) => {
  const value = process.env[name] ?? fallback;
  if (value === undefined || value === "") throw new Error(`${name} não configurada`);
  return value;
};
const URL = env("SUPABASE_URL");
const KEY = env("SUPABASE_ANON_KEY");
const VIN = env("VERIFY_RLS_VIN", "9BWZZZ377VT004251");
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

const results = [];
const check = (name, passed) => results.push({ name, passed: Boolean(passed) });
const client = () => createClient(URL, KEY, { auth: { persistSession: false, autoRefreshToken: false } });

async function signIn(prefix, { mfa }) {
  const supabase = client();
  const { error } = await supabase.auth.signInWithPassword({
    email: env(`${prefix}_EMAIL`),
    password: env(`${prefix}_PASSWORD`),
  });
  if (error) throw new Error(`login de ${prefix} falhou`);
  if (mfa) {
    const { data } = await supabase.auth.mfa.listFactors();
    const factor = data?.totp.find((f) => f.status === "verified");
    if (!factor) throw new Error(`${prefix} não tem aplicativo autenticador ativo`);
    const { error: mfaError } = await supabase.auth.mfa.challengeAndVerify({
      factorId: factor.id,
      code: totp(env(`${prefix}_TOTP`)),
    });
    if (mfaError) throw new Error(`MFA de ${prefix} falhou`);
  }
  const { data: orgs } = await supabase.rpc("my_organizations");
  const org = (orgs ?? []).find((o) => o.status === "active");
  if (!org) throw new Error(`${prefix} sem organização ativa`);
  return { supabase, org };
}

/** JPEG mínimo e único: o hash muda a cada execução. */
function fakePhoto() {
  const bytes = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), randomBytes(64), Buffer.from([0xff, 0xd9])]);
  return { bytes, hash: createHash("sha256").update(bytes).digest("hex") };
}

async function maxKm(supabase) {
  const { data } = await supabase.from("vehicle_events").select("odometer_km").eq("vin", VIN);
  return Math.max(0, ...(data ?? []).map((row) => row.odometer_km));
}

function serviceEvent(orgId, km, photo, extra = {}) {
  return {
    vin: VIN, event_type: "service", service_type: "oil_change", service_date: today,
    odometer_km: km, attestor_type: "dealership", attestor_name: "nome inventado",
    attestor_org_id: orgId, source_channel: "app",
    odometer_photo_hash: photo.hash, odometer_photo_path: `${orgId}/${VIN}/${photo.hash}.jpg`,
    ...extra,
  };
}

// ── Anônimo ───────────────────────────────────────────────────────────
const anon = client();
const km = (await maxKm(anon)) + 100;
check("anônimo não grava no livro",
  (await anon.from("vehicle_events").insert(serviceEvent(randomUuid(), km, fakePhoto()))).error);
check("anônimo não lê as consultas",
  ((await anon.from("search_log").select("id").limit(1)).data ?? []).length === 0);
check("anônimo não lê o CNPJ das organizações",
  (await anon.from("organizations").select("cnpj").limit(1)).error);
check("anônimo não lê pedidos de titular",
  ((await anon.from("titular_requests").select("id").limit(1)).data ?? []).length === 0);

// ── Membro sem segundo fator ──────────────────────────────────────────
const a1 = await signIn("VERIFY_RLS_A", { mfa: false });
check("sessão aal1 não grava",
  (await a1.supabase.from("vehicle_events").insert(serviceEvent(a1.org.id, km, fakePhoto()))).error);

// ── Membro com MFA ────────────────────────────────────────────────────
const a = await signIn("VERIFY_RLS_A", { mfa: true });
const photo = fakePhoto();
const upload = await a.supabase.storage.from("odometer-photos")
  .upload(`${a.org.id}/${VIN}/${photo.hash}.jpg`, photo.bytes, { contentType: "image/jpeg" });
check("membro com MFA envia a foto na pasta da organização", !upload.error);
const created = await a.supabase.from("vehicle_events")
  .insert(serviceEvent(a.org.id, km, photo)).select("id, attestor_name, recorded_at").single();
check("membro com MFA grava pela própria organização", !created.error);
check("nome do atestador vem da organização, não do cliente",
  created.data?.attestor_name === a.org.display_name);
check("carimbo de entrada é do servidor",
  created.data && Math.abs(Date.parse(created.data.recorded_at) - Date.now()) < 120_000);
const eventId = created.data?.id ?? randomUuid();

const updated = await a.supabase.from("vehicle_events").update({ odometer_km: 1 }).eq("id", eventId).select("id");
check("update no livro é recusado", updated.error || (updated.data ?? []).length === 0);
const deleted = await a.supabase.from("vehicle_events").delete().eq("id", eventId).select("id");
check("delete no livro é recusado", deleted.error || (deleted.data ?? []).length === 0);
check("km que regride é recusado",
  (await a.supabase.from("vehicle_events").insert(serviceEvent(a.org.id, km - 50, fakePhoto()))).error);

// ── Outra organização ─────────────────────────────────────────────────
const b = await signIn("VERIFY_RLS_B", { mfa: true });
check("contas A e B são de organizações diferentes", a.org.id !== b.org.id);
// Foto que A enviou de verdade: a recusa tem de vir da RLS (42501), não de
// uma regra anterior sobre a foto.
const photoA2 = fakePhoto();
await a.supabase.storage.from("odometer-photos")
  .upload(`${a.org.id}/${VIN}/${photoA2.hash}.jpg`, photoA2.bytes, { contentType: "image/jpeg" });
const forged = await b.supabase.from("vehicle_events").insert(serviceEvent(a.org.id, km + 10, photoA2));
check("outra organização não grava em nome de A (RLS)", forged.error?.code === "42501");
const intruder = fakePhoto();
check("outra organização não envia foto na pasta de A",
  (await b.supabase.storage.from("odometer-photos")
    .upload(`${a.org.id}/${VIN}/${intruder.hash}.jpg`, intruder.bytes, { contentType: "image/jpeg" })).error);
check("outra organização não obtém URL assinada na pasta de A",
  (await b.supabase.storage.from("odometer-photos")
    .createSignedUploadUrl(`${a.org.id}/${VIN}/${intruder.hash}.jpg`)).error);
check("outra organização não lê a foto de A",
  (await b.supabase.storage.from("odometer-photos").download(`${a.org.id}/${VIN}/${photo.hash}.jpg`)).error);
const photoB = fakePhoto();
await b.supabase.storage.from("odometer-photos")
  .upload(`${b.org.id}/${VIN}/${photoB.hash}.jpg`, photoB.bytes, { contentType: "image/jpeg" });
const stolen = await b.supabase.from("vehicle_events").insert(serviceEvent(b.org.id, km, photoB, {
  corrects_event_id: eventId, correction_reason: "tentativa de corrigir o alheio",
}));
check("outra organização não corrige evento de A",
  stolen.error?.message.includes("so quem gravou") === true);

function randomUuid() {
  return crypto.randomUUID();
}

for (const { name, passed } of results) console.log(`${passed ? "ok  " : "FALHOU"}  ${name}`);
const failed = results.filter((r) => !r.passed).length;
console.log(failed === 0 ? `\n${results.length} verificações, todas ok` : `\n${failed} de ${results.length} falharam`);
process.exit(failed === 0 ? 0 : 1);
