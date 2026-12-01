// Travas do reset da demonstração (A17), puras para poderem ser testadas.

const REF = /^[a-z0-9]{20}$/;

/** Extrai o ref do projeto Supabase da connection string (direta ou pooler). */
export function refDoProjeto(databaseUrl) {
  let url;
  try {
    url = new URL(databaseUrl);
  } catch {
    return null;
  }
  const direto = /^db\.([a-z0-9]+)\.supabase\.co$/.exec(url.hostname);
  if (direto) return REF.test(direto[1]) ? direto[1] : null;
  if (url.hostname.endsWith(".pooler.supabase.com")) {
    const usuario = /^[^.]+\.([a-z0-9]+)$/.exec(decodeURIComponent(url.username));
    if (usuario && REF.test(usuario[1])) return usuario[1];
  }
  return null;
}

/** Devolve o ref autorizado ou lança com o motivo da recusa. */
export function autorizarReset(env) {
  const databaseUrl = env.DATABASE_URL ?? "";
  if (!databaseUrl) throw new Error("DATABASE_URL não configurada.");
  const ref = refDoProjeto(databaseUrl);
  if (!ref) throw new Error("Não foi possível ler o ref do projeto Supabase na DATABASE_URL.");
  const producao = env.LASTRO_PRODUCTION_REF ?? "";
  if (producao && producao === ref) throw new Error("Recusado: a DATABASE_URL aponta para PRODUÇÃO.");
  const confirmado = env.LASTRO_DEMO_RESET_CONFIRM ?? "";
  if (confirmado !== ref) {
    throw new Error(`Recusado: defina LASTRO_DEMO_RESET_CONFIRM=${ref} para confirmar este projeto.`);
  }
  return ref;
}

/** Variáveis libpq para o psql: a senha não aparece na lista de processos. */
export function ambientePsql(databaseUrl) {
  const url = new URL(databaseUrl);
  return {
    PGHOST: url.hostname,
    PGPORT: url.port || "5432",
    PGUSER: decodeURIComponent(url.username),
    PGPASSWORD: decodeURIComponent(url.password),
    PGDATABASE: url.pathname.replace(/^\//, "") || "postgres",
    PGSSLMODE: "require",
  };
}
