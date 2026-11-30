// Volta o banco de DEMONSTRAÇÃO/staging ao estado do seed (A17).
//
//   DATABASE_URL=... LASTRO_DEMO_RESET_CONFIRM=<ref> \
//   LASTRO_PRODUCTION_REF=<ref de produção> node scripts/reset-demo.mjs [--dry-run]
//
// Roda na máquina de uma pessoa, com a connection string de um usuário
// privilegiado do banco; nunca com chave dentro da aplicação. Recusa se o ref
// confirmado não bater com o host da DATABASE_URL ou se for o de produção.
// Executa supabase/scripts/reset_demo.sql numa única transação via psql
// (PSQL_BIN para outro caminho) e imprime quantas linhas apagou por tabela.
//
// Fotos do odômetro: apagar objeto do Storage exige a Storage API (apagar
// linha em storage.objects deixa o arquivo órfão). Limpar o bucket
// `odometer-photos` pelo painel do Supabase; não há service_role no repositório.
//
// Honestidade: o livro `vehicle_events` é append-only para a aplicação (sem
// policy de UPDATE/DELETE, grants revogados), mas quem tem a senha do banco
// consegue apagá-lo, como este script faz. Essa janela de administrador é
// exatamente o motivo de o livro migrar para um registro on-chain mais
// adiante (ARCHITECTURE.md): lá, nem o operador reescreve o histórico.
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { ambientePsql, autorizarReset } from "./lib/reset-demo-guards.mjs";

const SQL = fileURLToPath(new URL("../supabase/scripts/reset_demo.sql", import.meta.url));

try {
  const ref = autorizarReset(process.env);
  if (process.argv.includes("--dry-run")) {
    console.log(`[dry-run] projeto ${ref} autorizado; executaria ${SQL} numa transação.`);
    process.exit(0);
  }
  const env = { ...process.env, ...ambientePsql(process.env.DATABASE_URL) };
  delete env.DATABASE_URL;
  const args = ["-X", "-v", "ON_ERROR_STOP=1", "-1", "-f", SQL];
  execFile(process.env.PSQL_BIN || "psql", args, { env }, (erro, saida, falha) => {
    if (saida) console.log(saida);
    if (erro) {
      console.error(falha || erro.message);
      process.exit(1);
    }
    console.log(`Projeto ${ref} de volta ao seed. Lembre de limpar o bucket odometer-photos.`);
  });
} catch (erro) {
  console.error(erro instanceof Error ? erro.message : erro);
  process.exit(1);
}
