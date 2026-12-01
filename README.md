# Lastro — histórico veicular

Consulta do histórico completo de um veículo por **placa** ou **chassi (VIN)**: linha do
tempo de revisões, **veredito em 5 segundos**, detecção automática de **fraude de
odômetro**, recalls pendentes e verificação de integridade do histórico.

> **Aviso:** todos os veículos são **fictícios** e **não há blockchain nesta fase**. A PoC
> valida a experiência de consulta; a arquitetura já reserva o ponto onde a blockchain
> pluga depois — ver [ARCHITECTURE.md](ARCHITECTURE.md).

## Rodar

```bash
npm install
npm run dev       # http://localhost:3000
```

**Sem nenhuma configuração**, a aplicação usa os fixtures locais de `data/vehicles/` e
funciona por completo. Para ler do Supabase, copie `.env.example` para `.env.local` e
preencha as duas variáveis (ver [Banco de dados](#banco-de-dados)). O rodapé mostra qual
fonte está ativa.

Outros comandos: `npm run test` (Vitest), `npm run build`, `npm run lint`,
`npx tsc --noEmit`.

## Demonstração

| Consulta | Cenário |
| --- | --- |
| `BRA0S17` | Histórico limpo — veredito verde |
| `ABC1234` | Sem fraude de km, mas com **recall de airbag pendente** |
| `XYZ9A87` | **Fraude de odômetro** (88.500 → 52.000 km) + registro retroativo + lacunas |
| `AAA0A00` | Placa válida sem histórico (estado vazio) |

A URL canônica do relatório é `/consulta/XYZ9A87` — compartilhável e com
**imagem de preview própria**, que mostra o veredito do veículo quando o link
é enviado em WhatsApp, Slack ou redes. `/consulta?placa=X` e `/?placa=X`
continuam funcionando e redirecionam para ela. Funciona também por VIN
(ex.: `9BWZZZ377VT004251`).

Em placa válida sem histórico, a tela oferece deixar um e-mail para ser
avisado. É a métrica que responde à pergunta da PoC — os e-mails ficam em
`vehicle_interest`, gravável por qualquer visitante e **legível apenas pelo
administrador do banco** (LGPD).

## Área da organização (oficina e revenda)

A entrada é **só por convite** e cada gravação exige **segundo fator** (aplicativo
autenticador, TOTP). O caminho: `/oficina/login` → `/oficina/mfa` (ativar o
aplicativo ou digitar o código) → `/oficina/registrar`.

O registro de serviço pede: placa → km → tipo de serviço → **itens trocados** →
**próxima revisão** → chave da nota fiscal (NF-e de 44 dígitos ou NFS-e de 50) →
foto do odômetro. A foto vai para `org/vin/<sha256>` no Storage privado e o servidor
**baixa e confere** o arquivo guardado (tamanho, tipo pelos bytes, sha256) antes de
gravar. O OCR compara o km da foto com o digitado.

Ao gravar, a organização recebe um **recibo com o elo do registro na cadeia**
(`/oficina/recibo/[id]`) e revê o que enviou em `/oficina/registros`. O evento
aparece na hora no relatório do comprador e **não pode ser editado nem removido**:
correção é um evento novo que aponta para o original.

## Banco de dados

O Postgres do Supabase é uma implementação das interfaces de `lib/repository/`, não
uma dependência da tela. O esquema vive em **migrações numeradas**
([`supabase/migrations/`](supabase/migrations/)); o seed é gerado dos fixtures.

```bash
npm run db:seed              # regera supabase/seed.sql a partir de data/vehicles
npm run db:seed:check        # falha se o seed estiver desatualizado
supabase start               # Supabase local (Docker): aplica migrações e seed
npm run test:db              # testes pgTAP das regras do banco (supabase/tests)
```

Para staging: `supabase link --project-ref <ref>` e `supabase db push`.

A aplicação usa **somente a chave publicável** (`sb_publishable`); nenhuma chave que
ignore RLS existe no projeto. Quem decide o que cada sessão pode fazer é o banco:

| Tabela | Leitura | Escrita |
| --- | --- | --- |
| `vehicles`, `recalls` | pública | só o dono do banco (seed) |
| `vehicle_events` (o livro) | pública | `INSERT` de membro com MFA, em nome da própria organização; nunca `UPDATE`/`DELETE` |
| `organizations` | pública só nome, tipo e cidade | só por RPC |
| `memberships`, `contacts`, `invitations` | membros da própria organização | só por RPC |
| `listings` | membros da revenda; público só por `share_token` (RPC) | membros com MFA |
| `search_log`, `vehicle_interest`, `report_views`, `titular_requests` | só a organização `platform` | `INSERT` aberto, com cota diária |

Os triggers do livro impõem o carimbo de entrada, o tipo e o nome do atestador
(vindos da organização), o CNPJ da NF-e, as regras de correção, o km monotônico e a
cota de 50 eventos por organização por dia. A prova executável, contra um banco real:

```bash
node --env-file=.env.staging scripts/verify-rls.mjs
```

Variáveis e contas de teste no cabeçalho do script. **Nunca contra produção**: o livro
é append-only e cada execução deixa um evento de teste.

## Publicar (Vercel)

| Variável | Observação |
| --- | --- |
| `SUPABASE_URL` | `https://SEU-PROJETO.supabase.co` |
| `SUPABASE_ANON_KEY` | a chave **publicável** (`sb_publishable_...`) |
| `TURNSTILE_SITE_KEY` | pública; liga o desafio no login |
| `TURNSTILE_SECRET_KEY` | só no servidor; sem ela o login segue sem desafio |

Sem as variáveis do Supabase o deploy funciona assim mesmo: a consulta pública usa os
fixtures e a área da organização explica que o banco não está configurado.

Ordem do primeiro deploy com o modelo v2: criar o projeto Supabase (região
`sa-east-1`), `supabase db push`, configurar as variáveis na Vercel, rodar o
`verify-rls.mjs` contra o staging e só então mergear na `main`, que publica em
produção.

## O que medir com a PoC no ar

Duas tabelas só de escrita respondem à pergunta original — as pessoas querem
isso? Ambas são ilegíveis pela chave pública; só o administrador do banco
consulta:

```sql
-- volume e cobertura das consultas
select date(created_at) as dia, count(*) as consultas,
       count(*) filter (where found) as com_historico
from public.search_log group by 1 order by 1 desc;

-- quem pediu para ser avisado
select plate, count(*) from public.vehicle_interest group by 1 order by 2 desc;
```

## Documentação

- [ARCHITECTURE.md](ARCHITECTURE.md) — camadas e a costura para a blockchain
- [CONVENTIONS.md](CONVENTIONS.md) — padrões de código
- [SECURITY.md](SECURITY.md) — práticas de segurança
- [docs/ANALISE-MERCADO.md](docs/ANALISE-MERCADO.md) — pesquisa de mercado e roadmap
