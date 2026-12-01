# Práticas de segurança

## O que o sistema garante — e o que não garante

A pergunta honesta é: *"e se o dono pagar para a oficina dizer que fez a revisão
sem ter feito?"*. Nenhum sistema impede uma parte confiável de mentir na entrada —
nem cartório, nem blockchain. O que se pode fazer é **encarecer a mentira**.

**O Lastro garante:** que este número de quilometragem foi registrado nesta data,
por esta entidade identificada, vinculado a esta chave de NF-e e a esta foto — e
que nada disso pode mais ser alterado ou removido, nem pela oficina, nem por nós.

**O Lastro não garante:** que o serviço físico ocorreu, nem que a nota fiscal
corresponde ao serviço descrito. Essa verificação depende da SEFAZ (seam
documentado em `ARCHITECTURE.md`) e, no limite, de inspeção física.

Três mecanismos elevam o custo da fraude:

1. **Vínculo com NF-e.** Registrar exige informar a chave de uma nota fiscal com
   dígito verificador válido. A fraude deixa de ser "digitar um texto" e passa a
   exigir **emitir nota fiscal falsa** — crime fiscal, com a Receita do outro lado.
2. **Cruzamento emitente ↔ oficina.** O CNPJ embutido na chave é comparado com o
   da oficina autenticada. Divergência **não bloqueia** (matriz, filial e rede
   emitem legitimamente), mas fica gravada e **aparece no relatório do comprador**.
3. **Km monotônico na escrita.** Um registro com km menor que o último é recusado
   **antes de existir** — no domínio e, sobretudo, por trigger no Postgres, que
   vale mesmo para quem chamar a API direto.

## Superfície de escrita (modelo v2)

- **Quem atesta é sempre uma organização**, e ela vem da membership de
  `auth.uid()` no servidor (`lib/oficina/session.ts`), nunca de campo de
  formulário. A policy de `INSERT` do livro exige `attestor_org_id` entre as
  organizações ativas do usuário **e sessão `aal2`** (MFA TOTP verificado).
- **O que decide a confiança é carimbado pelo banco** (trigger
  `stamp_vehicle_event`): hora de entrada, autor, tipo e nome do atestador
  (cadastrados por nós na organização), CNPJ embutido na NF-e e a divergência
  com o da organização. O status `confirmed` da nota só vem do servidor (C13).
- **Append-only de verdade:** sem policy de `UPDATE`/`DELETE` e com os grants de
  escrita revogados; correção é um evento novo, do mesmo veículo e da mesma
  organização, em até 30 dias, uma única vez (índice único). Provado por
  `supabase/tests/*.sql` (pgTAP) e por `scripts/verify-rls.mjs` contra o banco
  real, com sessões de verdade.
- **Foto do odômetro em bucket privado**, no caminho `org/vin/<sha256>.<ext>`,
  com policy restrita à pasta da própria organização. O banco recusa evento
  cuja foto não exista no bucket nesse caminho, e o servidor baixa o objeto e
  confere tamanho, tipo pelos bytes e sha256 antes de gravar
  (`PhotoStorage.verify`). O relatório público mostra só o hash.
- **NF-e é dado sensível.** O relatório exibe a chave **mascarada**; a NFS-e não
  traz emitente na chave, então nenhum emitente é exibido para ela.
- **Login:** entrada só por convite (autocadastro desligado), mensagem genérica
  para não revelar e-mails, Turnstile conferido no servidor quando configurado.
- **Erro do banco não vai para a tela.** As actions traduzem a recusa em
  mensagem em português (`lib/oficina/messages.ts`).

### Limite conhecido: o resultado do OCR

O OCR roda no servidor do app, que grava com a sessão do próprio membro. Sem
uma chave privilegiada (que o projeto proíbe), o banco não distingue o
servidor do membro: um membro com MFA que chame a API direto consegue declarar
que a foto "bateu". Isso fica **atestado pela organização**, como a própria
foto, e rastreável (`created_by`). A confiança `high` só vale para concessionária
e rede autorizada, cadastradas por nós.

## Escrita pública e cotas

- **Cota de 50 eventos por organização por dia** de Brasília (trigger).
- **Tabelas de insert anônimo** (`search_log`, `vehicle_interest`,
  `report_views`, `titular_requests`) só são lidas pela organização `platform`
  e têm cota por chave de negócio, não por pessoa: o projeto não guarda IP.
  Proteção por origem é da borda (firewall da Vercel). O canal do titular
  (LGPD) não tem teto global baixo, para não poder ser calado.

Assimetria que vale registrar: enquanto os dados vivem só no Postgres, **o dono
do banco consegue apagar o que a organização e a aplicação não conseguem**. É a
lacuna que a ancoragem on-chain fecha na próxima fase.

## Práticas gerais

- **Sem segredos no repositório.** As credenciais do Supabase ficam em `.env.local`
  (o `.gitignore` cobre `.env*`); `.env.example` documenta as variáveis sem valores reais.
- **Somente a chave publicável (`sb_publishable`).** É pública por design e está contida
  pelo Row Level Security; nenhuma chave que ignore RLS (`service_role`, `sb_secret`)
  existe neste projeto nem no ambiente de execução. Operação privilegiada é função
  `security definer` com verificação explícita e `search_path` vazio.
- **Entrada nunca é usada crua.** Placa/VIN passam por `normalizeIdentifier` +
  validação de formato (`domain/plate.ts`) antes de qualquer uso.
- **Todo dado de fonte externa é validado por Zod** (`lib/schema.ts`) antes de ser
  renderizado — fixtures hoje, respostas on-chain amanhã. O contrato do
  `VehicleRepository` exige isso de qualquer implementação.
- **Sem `dangerouslySetInnerHTML`** nem injeção de HTML; o React escapa tudo.
- **Sem PII.** Veículos, VINs, placas e oficinas são fictícios. O VIN é tratado como
  identificador sensível: mascarado na UI e, na fase on-chain, armazenado apenas como
  hash.
- **Headers de segurança** em `next.config.ts` (CSP, HSTS em produção,
  `frame-ancestors 'none'`, Permissions-Policy e os básicos), testados no CI.
- **Dependências mínimas e fixadas.** Apenas `zod`, `@supabase/supabase-js` e `vitest`
  além do scaffold; `.npmrc` com `save-exact=true`.
- **Rotacionar credencial exposta.** Qualquer chave ou senha que apareça em chat, print,
  log ou commit é considerada comprometida e deve ser rotacionada no painel do Supabase.

## Riscos conhecidos e aceitos (2026-07)

`npm audit` reporta vulnerabilidades **transitivas** nas ferramentas de build/lint das
versões estáveis mais recentes (minimatch via ESLint; postcss embutido no Next;
sharp/libvips). Não afetam o runtime desta PoC local e as "correções" do npm exigiriam
downgrades quebrados (ex.: `next@9`). Decisão: **não** rodar `npm audit fix --force`;
reavaliar a cada atualização de dependências.

## Retenção e reset da demonstração

- **Retenção (spec §8, migration `0017`):** `search_log` e `report_views` viram contagem mensal
  (`search_log_mensal`, `report_views_mensal`, só a plataforma lê) após 13 meses e a linha bruta
  é apagada; `vehicle_interest` some após 12 meses. Roda todo dia às 03:30 de Brasília pelo
  `pg_cron` (job `lastro-retencao`). Conferir com `select * from cron.job;`. `idempotency_keys`
  (24 h) entra quando a tabela existir.
- **Reset da demonstração (`scripts/reset-demo.mjs`):** devolve staging/demo ao seed, só com
  `LASTRO_DEMO_RESET_CONFIRM` igual ao ref do projeto e nunca no ref de `LASTRO_PRODUCTION_REF`.
  Usa a senha do banco, na máquina de uma pessoa; nunca chave na aplicação. O livro é
  append-only para o app, mas quem tem a senha do banco consegue apagá-lo: é essa janela que a
  migração futura para um registro on-chain fecha (`ARCHITECTURE.md`). As fotos do bucket
  `odometer-photos` se apagam pelo painel (Storage API), não pelo script.

## Rotação de chaves

Rodar a cada 90 dias, na saída de alguém do time ou diante de qualquer suspeita de vazamento.

1. **Chave publicável (`sb_publishable_…`):** criar uma nova em *Project Settings → API Keys*,
   trocar `NEXT_PUBLIC_SUPABASE_*` na Vercel (Preview e Production), publicar, conferir o site e
   só então revogar a antiga. Ela não dá acesso sozinha (quem protege é a RLS), mas sai do ar
   junto com quem a copiou.
2. **Chaves de assinatura de JWT:** em *JWT Signing Keys*, criar a chave nova como *standby*,
   promovê-la a atual, esperar o tempo de vida dos tokens (1 h por padrão) e revogar a anterior.
   Sessões assinadas pela chave revogada caem e o usuário entra de novo.
3. **Segredo do Turnstile:** gerar um novo no painel da Cloudflare, atualizar a variável de
   servidor na Vercel, publicar e conferir o formulário; o segredo antigo deixa de valer na hora.
4. **Senha do banco:** *Database Settings → Reset database password*; atualizar o `DATABASE_URL`
   de quem roda migrations e scripts de administração (cofre de senhas, nunca no git). A
   aplicação não usa essa senha, então não há deploy a fazer.
5. Registrar a data da rotação e quem fez. Nunca colar chave em issue, PR, chat ou log.

## Checklist de produção do Supabase

Conferir antes do primeiro uso comercial e a cada mudança de plano:

- [ ] **RLS ligada em todas as tabelas** de `public` e `audit` (o *Security Advisor* sem alertas);
      `npm run verify:rls` verde contra staging.
- [ ] **MFA obrigatório** para toda escrita (já exigido por `has_mfa()`) e TOTP habilitado no Auth.
- [ ] **SMTP próprio** configurado (o SMTP padrão do Supabase tem limite baixo e não é para produção).
- [ ] **Confirmação de e-mail** ligada; autocadastro desligado (entrada só por convite).
- [ ] **Política de senha:** mínimo de 12 caracteres, com letras, números e símbolos.
- [ ] **Proteção contra senha vazada** (HaveIBeenPwned) ligada.
- [ ] **Rate limits do Auth** revisados (e-mail, OTP, verificação, renovação de token).
- [ ] **Backups:** diários conferidos; **decisão sobre PITR** registrada (custo × perda máxima aceitável).
- [ ] **Restrições de rede:** acesso direto ao Postgres limitado aos IPs de quem administra;
      SSL obrigatório.
- [ ] **`pg_cron`** com o job `lastro-retencao` ativo.
- [ ] Nenhuma chave `service_role`/`sb_secret` na Vercel nem no repositório.
- [ ] `LASTRO_PRODUCTION_REF` definido na máquina de quem roda o reset da demonstração.
