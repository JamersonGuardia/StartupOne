# Arquitetura

Camadas com dependências apontando **para dentro**: a UI depende do domínio; o domínio
não depende de nada.

```
  UI (app/, components/)
        ↓ depende de
  Domínio (domain/) — tipos + regras puras (anomalia, placa/VIN)
        ↑ implementado por
  Dados (lib/repository/)
        ├── FixtureVehicleRepository  → lê data/vehicles/*.json          (padrão, sem config)
        ├── SupabaseVehicleRepository → lê vehicle_events via chave publicável + RLS
        └── OnChainVehicleRepository  → lê da blockchain via viem        (FUTURO — não implementado)
```

**A troca de fixtures para banco já aconteceu, e nenhum componente de tela mudou** —
a prova prática de que a costura funciona.

## Fluxo de uma consulta

```
URL ?placa=xyz
  → app/consulta/page.tsx (Server Component)
    → lib/report.ts · lookupVehicleReport()          [composição]
        → domain/plate.ts · classifyIdentifier()     [puro]
        → lib/repository/index.ts · vehicleRepository [A COSTURA]
            → Fixture ou Supabase → Zod (lib/schema.ts) [MESMA validação]
        → domain/anomaly.ts · detectOdometerAnomalies() [puro]
    → components/* renderizam apenas dados validados e tipados
```

## A costura: como a blockchain entra depois

A UI conversa somente com a interface `VehicleRepository`
([lib/repository/VehicleRepository.ts](lib/repository/VehicleRepository.ts)):

```ts
export interface VehicleRepository {
  getByPlate(plate: string): Promise<VehicleHistory | null>;
  getByVin(vin: string): Promise<VehicleHistory | null>;
}
```

A escolha da implementação acontece em **um único ponto**:
[lib/repository/index.ts](lib/repository/index.ts) — hoje ele escolhe Supabase quando há
credenciais no ambiente e fixtures caso contrário. Na fase on-chain, o
`OnChainVehicleRepository` implementará a mesma interface (lendo a chain via viem e
validando as respostas com os **mesmos** schemas Zod de `lib/schema.ts`) e entrará ali.
**Nenhum arquivo de `app/`, `components/` ou `domain/` muda.**

## A ponta de escrita (oficina)

A escrita tem a **própria costura**, com a mesma filosofia da leitura:

```
  Tela da oficina (app/oficina/)
        ↓
  EventWriter.recordService()           [A COSTURA DE ESCRITA]
        ├── SupabaseEventWriter → vehicle_events + RLS + MFA (AGORA)
        └── OnChainEventWriter  → grava na chain             (FUTURO)

  FiscalDocValidator.validate()         [COSTURA DO DOCUMENTO FISCAL]
        ├── OfflineFiscalDocValidator → NF-e (DV) e NFS-e (tamanho) (AGORA)
        └── consulta online da nota   → ConsultarNFe / NFS-e nacional (PILOTO, C13)

  OdometerReader.read()                 [SEAM DA LEITURA DA FOTO]
        ├── TesseractOdometerReader → OCR local, best-effort   (AGORA)
        └── leitor com modelo de visão dedicado                (FUTURO)
```

O `OdometerReader` fecha o último buraco do modelo de ameaça: antes dele a
foto provava que existe evidência e que ela não foi trocada, mas ninguém
conferia se o número nela **bate** com o declarado. A leitura é best-effort —
falha, timeout ou foto ilegível gravam `unreadable` e não impedem o registro,
porque travar a oficina por causa de um reflexo no painel custaria mais do
que ganha. "Não conferido" e "não bateu" são estados distintos no banco.

A leitura dos registros da própria oficina (recibo e "meus registros") tem sua
própria interface, [WorkshopRecordsReader](lib/repository/WorkshopRecordsReader.ts),
porque a pergunta é outra: não é "a vida deste veículo", é "o que eu registrei".

Nenhuma das duas implementações futuras muda a tela: a tela fala com as
interfaces em [lib/repository/EventWriter.ts](lib/repository/EventWriter.ts)
e [lib/repository/FiscalDocValidator.ts](lib/repository/FiscalDocValidator.ts). O writer é criado por
requisição (`createEventWriter`), porque cada gravação usa a sessão da
oficina autenticada — diferente da leitura, que é um singleton.

### Fluxo de um registro

```
formulário → Server Action (app/oficina/registrar/actions.ts)
  → getAuthenticatedWorkshop()          [identidade vem do servidor]
  → serviceFormSchema (Zod)             [forma da entrada]
  → domain/serviceEntry.ts              [regra pura: km, NF-e, CNPJ]
  → FiscalDocValidator                  [costura]
  → inspectOdometerPhoto()              [tipo, tamanho, magic number, sha256]
  → uploadOdometerPhoto()               [bucket privado, caminho = hash]
  → EventWriter.recordService()         [A COSTURA]
      → Postgres: RLS (organização da membership + aal2) + triggers do livro
```

### Duas identidades por registro

`attestor_type` é o **tipo** de quem atestou (concessionária, oficina, vistoria,
loja de seminovos) e alimenta o badge e a confiança. `attestor_org_id` é a
**organização** que gravou, e só existe em eventos da ponta de escrita; `created_by`
é a pessoa. O tipo vem do cadastro da organização, nunca do formulário. São papéis
distintos: fundi-los apagaria a procedência do histórico importado.

### O banco não é a arquitetura

O Postgres é um detalhe de implementação atrás da interface: o domínio não sabe que ele
existe, e `supabase/seed.sql` é gerado a partir dos mesmos fixtures — as duas fontes
produzem exatamente o mesmo `VehicleHistory`. O esquema já reflete a tese do produto: o
RLS libera apenas `SELECT`, sem policy de `UPDATE`/`DELETE`, tornando o histórico
append-only para qualquer cliente.

Regras para qualquer implementação: devolver só dados validados por Zod, eventos
(`VehicleHistory.events`) ordenados por data ascendente, e receber identificadores já
normalizados.

Os arquivos de `data/vehicles` declaram o formato em que foram escritos
(`schemaVersion`, hoje 2). O repositório de fixtures recusa arquivo sem versão ou de
versão diferente; a versão é do arquivo e não chega ao domínio.

## Domínio puro

`domain/` não importa React, Zod nem fonte de dados — só tipos e funções puras, todas
testadas em `tests/`:

- `anomaly.ts` — detecção de anomalia de km em pares consecutivos:
  `odometer_rollback` (km diminuiu) e `implausible_mileage_jump` (média diária
  > 500 km/dia, constante `MAX_PLAUSIBLE_KM_PER_DAY`).
- `plate.ts` — normalização e validação de placa (antiga e Mercosul) e VIN
  (17 caracteres, sem I/O/Q).
- `mileage.ts` — km atual e média anual comparada à referência nacional.
- `ownership.ts` — quantos donos o veículo teve. A transferência de
  propriedade é um evento da MESMA linha do tempo (`ownership_transfer`),
  porque registra quilometragem — é o que a vistoria e o RENAVE fazem — e por
  isso também alimenta a detecção de anomalia.
- `maintenance.ts` — itens vencidos por tempo/quilometragem e revisão prevista
  já ultrapassada. Deriva tudo dos itens registrados: nenhum campo extra é
  preenchido pela oficina para o alerta existir.
- `nfe.ts` / `cnpj.ts` / `serviceEntry.ts` — validação da nota fiscal, do CNPJ
  e a regra de aceitação de um novo registro.
- `integrity.ts` — integridade da linha do tempo: registro retroativo
  (`recordedAt` muito posterior a `date`), serviço declarado para depois do
  próprio registro, e lacunas acima de 24 meses.
- `calendarDay.ts` — dia civil de Brasília de um instante. É o que permite
  comparar o carimbo de entrada, que tem hora, com a data declarada do serviço.
- `ledger.ts` — encadeamento de hashes (cada registro depende do anterior).
  **Simulação didática com FNV-1a**, rotulada como tal na UI; a fase on-chain
  usará hash criptográfico e ancoragem real.

## Duas datas por registro, e por que importam

`date` é quando o serviço foi **declarado** como realizado; `recordedAt` é
quando o registro **entrou** no histórico. Num histórico append-only ninguém
altera o carimbo de entrada — só pode declarar uma data de serviço anterior.
Por isso a cadeia de hashes segue a ordem de `recordedAt` (ordem de entrada),
enquanto a linha do tempo exibe a ordem de `date`: um registro retroativo
aparece no meio da timeline mas no fim da cadeia, e isso fica visível.

As duas têm formatos diferentes de propósito. `date` é um dia civil
(`YYYY-MM-DD`), porque é o que a oficina declara. `recordedAt` é um instante
ISO 8601 completo, com hora e offset, porque é o que o servidor carimba. As
regras de integridade comparam as duas pelo dia civil de Brasília: um evento
gravado às 22h chega do banco como 01h do dia seguinte em UTC, e nem por isso
é retroativo ou futuro. A cadeia ordena pelo instante e usa a forma canônica
dele no hash, para o elo não depender do offset em que a fonte escreveu.

## Confiança da fonte

Cada `VehicleEvent` carrega um `attestor` (concessionária, rede autorizada,
oficina independente, vistoria, proprietário). A UI exibe a procedência porque a
confiança do relatório depende de quem atestou, não só do conteúdo — é a base do
modelo multi-atestador (com assinatura por fonte) previsto para a fase 2.

## Decisões registradas para o futuro (fora do escopo da PoC)

- Prioridades ainda abertas da análise de mercado (ver
  [docs/ANALISE-MERCADO.md](docs/ANALISE-MERCADO.md)): `workshopId`/CNPJ,
  tipos de evento como union (transferência de dono, vistoria), histórico vazio
  representável e semáforo de risco com dados de bureau (leilão, sinistro,
  gravame).

- **VIN é identificador sensível**: on-chain será publicado apenas como hash, nunca em
  texto puro. A UI já o exibe mascarado.
- Dígito verificador do VIN (ISO 3779) não é validado na PoC — só o formato.
- Detecção de desordem de datas entre registros: regra futura de anomalia.
- A latência simulada de 400 ms no `FixtureVehicleRepository` será substituída pela
  latência real da chain.
