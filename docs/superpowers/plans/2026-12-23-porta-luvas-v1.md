# porta-luvas v1: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** bot do Telegram que registra abastecimentos e serviços, avisa manutenções e vencimentos e exporta os dados.

**Architecture:** um único Worker recebe o webhook (Hono + grammY) e o Cron Trigger. Cada conversa é uma máquina de estados pura (`Flow`), com o estado guardado no D1; regras de consumo e lembretes são funções puras em `src/domain`.

**Tech Stack:** TypeScript, Cloudflare Workers + D1, Hono 5, grammY 1, Drizzle ORM 0.45 / drizzle-kit 0.31, Vitest 5 com `@cloudflare/vitest-plugin` ≥ 1.4, Biome 2, Wrangler 4, Node 24.

**Spec:** [docs/specs/2026-12-23-porta-luvas-design.md](../../specs/2026-12-23-porta-luvas-design.md)

## Global Constraints

- Somente planos gratuitos. CPU: 10 ms por requisição e por Cron. Um único Cron: `0 12 * * *` (9h de Brasília).
- Repositório público: nenhum token, ID do Telegram, placa, Renavam, chassi ou dado real em código, testes, issues ou logs.
- Secrets: `BOT_TOKEN`, `WEBHOOK_SECRET`, `ALLOWED_USER_ID` (localmente em `.dev.vars`).
- Textos do bot, documentação e issues em português; código, tabelas e commits (`feat:`, `fix:`, `chore:`, `docs:`) com identificadores em inglês.
- Dinheiro em centavos (`Cents`), volume em mililitros (`Ml`), km inteiro; datas `YYYY-MM-DD` (`IsoDate`) em `America/Sao_Paulo`; IDs de registro em UUID texto.
- `src/domain` e `src/flows` não importam grammY, Hono nem Drizzle.
- Sem o plugin `conversations` do grammY: o estado fica na tabela `sessions`.
- Commits com o e-mail `noreply` já configurado no repositório.
- Cada tarefa é um branch e um PR que fecha sua issue (a Tarefa 1 passa a valer assim que a CI existir).

## Review Focus

1. Números no formato brasileiro (`98.500`, `289,90`, `45.2`, `R$ 289,90`): lidos corretamente ou recusados com nova pergunta (Tarefa 5).
2. Reenvio do mesmo update pelo Telegram ou toque duplo em "Confirmar": um único registro (Tarefa 6).
3. Lançamento à noite (já é o dia seguinte em UTC) e data sem ano na virada do ano: a data é a de São Paulo (Tarefa 5).
4. Banco recém-criado (sem km e sem histórico de manutenção): nenhum erro e nenhum aviso falso de atraso (Tarefa 9).
5. Abastecimento retroativo ou fora de ordem: aceito com alerta, e o consumo continua correto (Tarefa 5).

## Estrutura de arquivos

```
src/index.ts                 fetch (Hono) e scheduled
src/env.ts                   tipo Env
src/db/schema.ts, repo.ts    tabelas e consultas
src/domain/parse.ts, date.ts, fuel.ts, reminders.ts, csv.ts
src/flows/types.ts, fueling.ts, service.ts, due.ts, odometer.ts, plans.ts, edit.ts, router.ts
src/bot/bot.ts, auth.ts      adaptação grammY
src/jobs/daily.ts            cron
scripts/set-webhook.ts, dev-poll.ts
test/                        espelha src/
```

---

### Task 1: Base do projeto, CI e GitHub

**Files:** Create `package.json`, `tsconfig.json`, `biome.json`, `wrangler.jsonc`, `vitest.config.ts`, `src/index.ts`, `src/env.ts`, `test/health.test.ts`, `.github/workflows/ci.yml`, `.github/dependabot.yml`, `.github/ISSUE_TEMPLATE/{bug,feature}.yml`, `.github/pull_request_template.md`, `.dev.vars.example`, `LICENSE`.

**Interfaces:** Produces `interface Env { DB: D1Database; BOT_TOKEN: string; WEBHOOK_SECRET: string; ALLOWED_USER_ID: string }`; default export `{ fetch, scheduled }`; scripts `dev`, `test`, `lint`, `typecheck`, `db:generate`, `db:migrate:local`.

- [ ] **Step 1:** Criar milestone `v1` e uma issue por tarefa deste plano (`gh issue create --milestone v1`), com o título da tarefa e link para o plano.
- [ ] **Step 2:** Criar a configuração. `engines.node >= 22.12`; `wrangler.jsonc` com `name: "porta-luvas"`, binding D1 `DB`, `migrations_dir: "migrations"`, `triggers.crons: ["0 12 * * *"]`.
- [ ] **Step 3:** Escrever `test/health.test.ts`:

```ts
it("responde o health check", async () => {
  const res = await exports.default.fetch("https://x/health"); // exports de "cloudflare:workers"
  expect(res.status).toBe(200);
  expect(await res.text()).toBe("ok");
});
```

- [ ] **Step 4:** `npm test` falha; implementar `GET /health`; `npm test`, `npm run lint` e `npm run typecheck` passam.
- [ ] **Step 5:** `ci.yml` (job `ci`: `npm ci`, lint, typecheck, test; em PR e push na `main`), Dependabot semanal para `npm` e `github-actions`, templates em português, LICENSE MIT (Wendell Borges, 2026).
- [ ] **Step 6:** Commit, push e conferir `gh run watch` verde.
- [ ] **Step 7:** Via `gh api`: proteger a `main` (PR obrigatório, check `ci`, zero aprovações) e ligar secret scanning com push protection e alertas do Dependabot.
- [ ] **Step 8 (dono):** rodar `gh auth refresh -s project`. Depois, criar o Project "porta-luvas" e adicionar as issues.

### Task 2: Esquema do banco

**Files:** Create `src/db/schema.ts`, `drizzle.config.ts`, `migrations/*`, `test/apply-migrations.ts`, `test/db/schema.test.ts`; Modify `vitest.config.ts`.

**Interfaces:** Produces as tabelas abaixo (nomes em `snake_case`, campos Drizzle em `camelCase`):

| Tabela | Colunas |
|---|---|
| `vehicles` | id, name |
| `fuelings` | id, vehicle_id, date, km, volume_ml, total_cents, full_tank, fuel_type (`regular`\|`additive`), station?, created_by, created_at |
| `service_visits` | id, vehicle_id, date, km, shop, total_cents, created_by, created_at |
| `service_items` | id, visit_id (cascade), description, plan_id?, cost_cents? |
| `odometer_readings` | id, vehicle_id, date, km, created_by, created_at |
| `maintenance_plans` | id, vehicle_id, name, interval_km?, interval_months?, baseline_date?, baseline_km? |
| `due_dates` | id, vehicle_id, kind (`ipva`\|`licensing`\|`insurance`\|`license`\|`other`), label, due_date, amount_cents?, paid_at?, created_by |
| `sessions` | chat_id (pk), state (JSON), updated_at |
| `processed_updates` | update_id (pk) |
| `notifications` | key (pk), last_sent_date |

- [ ] **Step 1:** Teste: após as migrações, existe exatamente um veículo (`id = "default"`, `name = "C4 Picasso"`) e 13 planos, todos com `baseline_date` nulo.
- [ ] **Step 2:** Rodar e ver falhar.
- [ ] **Step 3:** Schema, `npm run db:generate` e uma migração de seed. Planos iniciais (km / meses; **proposta a conferir com manual e mecânico**): óleo e filtro de óleo 10000/12; filtro de ar 20000/24; filtro de cabine 15000/12; filtro de combustível 20000/24; velas 40000/48; fluido de freio —/24; fluido de arrefecimento 60000/48; fluido do câmbio automático 60000/48; correia de acessórios 60000/48; correia dentada 60000/60; rodízio de pneus 10000/—; alinhamento e balanceamento 10000/12; bateria —/36.
- [ ] **Step 4:** Testes passam. **Step 5:** Commit.

### Task 3: Webhook, autorização e sessões

**Files:** Create `src/flows/types.ts`, `src/flows/router.ts`, `src/bot/bot.ts`, `src/bot/auth.ts`, `src/db/repo.ts`, `scripts/set-webhook.ts`, `scripts/dev-poll.ts`, `test/bot/webhook.test.ts`; Modify `src/index.ts`.

**Interfaces:** Produces:

```ts
type Input = { kind: "command"; name: string; args: string } | { kind: "text"; text: string } | { kind: "button"; data: string };
type Reply = { text: string; buttons?: { label: string; data: string }[][] };
type FlowResult<S> = { state: S | null; replies: Reply[]; effects?: Effect[] };
interface Flow<S> { start(args: string, ctx: FlowContext): FlowResult<S>; handle(state: S, input: Input, ctx: FlowContext): FlowResult<S> }
type FlowContext = { today: IsoDate; lastKm: number | null; lastFuelType: "regular" | "additive"; plans: { id: string; name: string }[] };
// Effect: união discriminada por `type`; cada tarefa acrescenta a sua.
type Session = { flow: string; state: unknown }
// botões de lista ou aviso (ex.: `paid:<id>`) funcionam sem sessão
// router.ts
route(session: Session | null, input: Input, ctx: FlowContext): FlowResult<Session>
// repo.ts
loadContext(db, today): Promise<FlowContext>
loadSession(db, chatId): Promise<Session | null>
wasProcessed(db, updateId): Promise<boolean>
applyResult(db, { updateId, chatId, userId, result }): Promise<void>  // um único db.batch
```

Rota `POST /telegram` com `webhookCallback(bot, "hono", { secretToken })`. `applyResult` grava efeitos, sessão e `update_id` atomicamente e só depois o bot responde.

- [ ] **Step 1:** Testes, com a API do Telegram substituída por um transformer do grammY que registra as chamadas:
  - sem o cabeçalho secreto ou com o errado → 401;
  - `/start` de outro `from.id`, ou em grupo → 200 e nenhuma mensagem enviada;
  - `/start` do dono em chat privado → uma mensagem com a lista de comandos;
  - o mesmo `update_id` duas vezes → uma única resposta;
  - `/cancelar` apaga a sessão; texto solto sem sessão → ajuda.
- [ ] **Step 2:** Ver falhar. **Step 3:** Implementar. Um comando novo descarta a sessão em andamento.
- [ ] **Step 4:** `set-webhook.ts` chama `setWebhook` (com `secret_token`) e `setMyCommands`, lendo tudo de variáveis de ambiente. `dev-poll.ts` faz `getUpdates` com o bot de desenvolvimento e repassa cada update ao `wrangler dev` local, sem túnel.
- [ ] **Step 5:** Testes passam; commit.

### Task 4: Primeiro deploy e medição de CPU

**Files:** Create `.github/workflows/deploy.yml`, `docs/setup.md`; Modify `wrangler.jsonc` (`database_id`).

- [ ] **Step 1 (dono):** seguindo `docs/setup.md`: criar os dois bots no `@BotFather`; `npx wrangler login`; `npx wrangler secret put` para os três secrets; criar um API token restrito a Workers e D1 e salvar `CLOUDFLARE_API_TOKEN` e `CLOUDFLARE_ACCOUNT_ID` em `gh secret set`.
- [ ] **Step 2:** `npx wrangler d1 create porta-luvas` e registrar o `database_id`.
- [ ] **Step 3:** `deploy.yml` na `main`: testes, `wrangler d1 migrations apply porta-luvas --remote`, `wrangler deploy`.
- [ ] **Step 4:** Merge, conferir o deploy e `GET /health`. **Dono:** rodar `set-webhook.ts` e mandar `/start`.
- [ ] **Step 5:** Com `npx wrangler tail --format json`, anotar o `cpuTime` de cinco mensagens em `docs/setup.md`. Acima de 8 ms, parar e rever o desenho com o dono antes da Tarefa 5.

### Task 5: Regras puras: entrada, datas e consumo

**Files:** Create `src/domain/{parse,date,fuel}.ts`, `test/domain/{parse,date,fuel}.test.ts`.

**Interfaces:** Produces:

```ts
parseKm(s: string): number | null
parseVolume(s: string): Ml | null
parseMoney(s: string): Cents | null
todayInSaoPaulo(now: Date): IsoDate
parseDate(s: string, today: IsoDate, prefer: "past" | "future"): IsoDate | null  // hoje, ontem, dd/mm, dd/mm/aaaa
addMonths(d: IsoDate, n: number): IsoDate
daysBetween(from: IsoDate, to: IsoDate): number
type FuelingPoint = { id: string; km: number; volumeMl: Ml; totalCents: Cents; fullTank: boolean }
type Segment = { fromId: string; toId: string; distanceKm: number; volumeMl: Ml; costCents: Cents; kmPerLiter: number; centsPerKm: number }
computeSegments(fuelings: FuelingPoint[]): Segment[]
```

- [ ] **Step 1:** Testes:

```ts
expect(parseKm("98.500")).toBe(98500);
expect(parseKm("98500,5")).toBeNull();
expect(parseVolume("45,2")).toBe(45200);
expect(parseVolume("45.2")).toBe(45200);
expect(parseMoney("R$ 1.289,90")).toBe(128990);
expect(parseMoney("289.90")).toBe(28990);
expect(parseMoney("-10")).toBeNull();
expect(todayInSaoPaulo(new Date("2027-01-01T01:30:00Z"))).toBe("2026-12-31");
expect(parseDate("30/12", "2027-01-02", "past")).toBe("2026-12-30");
expect(parseDate("15/01", "2026-12-23", "future")).toBe("2027-01-15");
expect(parseDate("31/02", "2026-12-23", "past")).toBeNull();
expect(addMonths("2027-01-31", 1)).toBe("2027-02-28");

const f = (id: string, km: number, volumeMl: number, totalCents: number, fullTank: boolean) =>
  ({ id, km, volumeMl, totalCents, fullTank });
const [s] = computeSegments([f("c", 1500, 30000, 18000, true), f("a", 1000, 40000, 24000, true), f("b", 1200, 20000, 12000, false)]);
expect(s).toMatchObject({ fromId: "a", toId: "c", distanceKm: 500, volumeMl: 50000, costCents: 30000, kmPerLiter: 10, centsPerKm: 60 });
expect(computeSegments([f("a", 1000, 40000, 24000, true)])).toEqual([]);
```

- [ ] **Step 2:** Ver falhar. **Step 3:** Implementar (ordenar por km; ignorar intervalos com distância zero). **Step 4:** Passar. **Step 5:** Commit.

### Task 6: Abastecimento e leitura de km

**Files:** Create `src/flows/{fueling,odometer}.ts`, `test/flows/{fueling,odometer}.test.ts`; Modify `router.ts`, `repo.ts`, `bot.ts`.

**Interfaces:** Consumes `Flow`, funções da Tarefa 5. Produces `fuelingFlow`, `odometerFlow`; effects `saveFueling`, `saveOdometer`; `repo.listFuelings(db): Promise<Fueling[]>`.

Comandos: `/abast` (passo a passo: km, litros, valor, tanque cheio) e `/abast <km> <litros> <valor> [data]` (pergunta só o tanque); `/km <valor>`; `/consumo` (último intervalo e média, ou o aviso de que faltam dois tanques cheios). No resumo, botões "Confirmar", "Cancelar", "Mudar data", "Combustível" e "Posto".

- [ ] **Step 1:** Testes: fluxo completo gera um `saveFueling` com `{ km: 98500, volumeMl: 45200, totalCents: 28990, fullTank: true, date: ctx.today, fuelType: ctx.lastFuelType }`; a linha única chega ao mesmo efeito; km menor que `ctx.lastKm` mostra alerta no resumo e ainda permite confirmar; valor inválido repete a pergunta sem avançar; "confirm" sem sessão responde "Nada para confirmar" sem efeito; no webhook, dois toques em "Confirmar" (updates diferentes) deixam uma linha em `fuelings`.
- [ ] **Step 2:** Ver falhar. **Step 3:** Implementar. **Step 4:** Passar. **Step 5:** Commit.

### Task 7: Visitas à oficina e planos de manutenção

**Files:** Create `src/flows/{service,plans}.ts`, testes correspondentes; Modify `router.ts`, `repo.ts`.

**Interfaces:** Produces `serviceFlow`, `plansFlow`; effects `saveVisit`, `savePlan`, `deletePlan`;

```ts
type PlanStatus = { id: string; name: string; intervalKm: number | null; intervalMonths: number | null; lastDate: IsoDate | null; lastKm: number | null }
repo.listPlanStatus(db): Promise<PlanStatus[]>  // último service_item do plano; sem ele, a baseline
```

Comandos: `/servico` (data, km, oficina, itens por botões dos planos ou texto livre, valor total; valor por item opcional) e `/servico <km> <valor> <oficina>; <item>, <item>`, casando itens com planos sem diferenciar acentos ou maiúsculas; `/planos` lista cada plano com intervalo e última execução ("sem registro"), permitindo editar intervalo e baseline, criar e apagar.

- [ ] **Step 1:** Testes: a linha `98500 450,00 Oficina Teste; oleo e filtro de oleo, palheta` gera dois itens, o primeiro ligado ao plano de óleo e o segundo com `planId: null`; `listPlanStatus` usa a visita mais recente e volta à baseline quando ela é apagada; editar o intervalo para vazio nos dois campos é recusado.
- [ ] **Step 2:** Ver falhar. **Step 3:** Implementar. **Step 4:** Passar. **Step 5:** Commit.

### Task 8: Vencimentos

**Files:** Create `src/flows/due.ts`, teste; Modify `router.ts`, `repo.ts`.

**Interfaces:** Produces `type Due = { id: string; kind: "ipva" | "licensing" | "insurance" | "license" | "other"; label: string; dueDate: IsoDate; amountCents: Cents | null }`, `dueFlow`; effects `saveDue`, `payDue`, `deleteDue`; `repo.listOpenDues(db): Promise<Due[]>`.

Comandos: `/vencimento` (tipo, data, valor opcional) ou `/vencimento ipva 15/01/2027 1850,00`; `/vencimentos` lista os abertos com "Paguei" (`paid:<id>`) e "Apagar" (com confirmação).

- [ ] **Step 1:** Testes: a linha acima gera `saveDue` com `kind: "ipva"`, `dueDate: "2027-01-15"`, `amountCents: 185000`; "Paguei" tira o item da lista; tocar em "Paguei" de novo não dá erro.
- [ ] **Step 2:** Ver falhar. **Step 3:** Implementar. **Step 4:** Passar. **Step 5:** Commit.

### Task 9: Lembretes diários

**Files:** Create `src/domain/reminders.ts`, `src/jobs/daily.ts`, `test/domain/reminders.test.ts`, `test/jobs/daily.test.ts`; Modify `src/index.ts`.

**Interfaces:** Consumes `PlanStatus`, `Due`, funções de data. Produces:

```ts
type Reminder = { key: string; text: string; dueId?: string }
buildReminders(input: { today: IsoDate; currentKm: number | null; lastKmDate: IsoDate | null; plans: PlanStatus[]; dues: Due[]; sent: Map<string, IsoDate> }): Reminder[]
runDaily(env: Env, now: Date): Promise<void>
```

Regras:
- Km atual: o da data mais recente entre abastecimentos, visitas e leituras (empate: o maior).
- Manutenção: avisa se faltam ≤ 1.000 km ou ≤ 30 dias; repete após 7 dias. Chave `plan:<id>:<lastDate>:<lastKm>`. Sem execução nem baseline, não avisa.
- Vencimento: estágios 30, 7 e 1, cada um enviado uma vez (chave `due:<id>:<estágio>`, só o estágio atual); vencido, `due:<id>:late` a cada 7 dias.
- Km: sem informação há mais de 30 dias, chave `km`, repete a cada 7. Banco sem nenhum km: nada a enviar.
- Uma única mensagem, com botão "Paguei" por vencimento. `notifications` só é gravada depois do envio bem-sucedido.

- [ ] **Step 1:** Testes para cada regra, incluindo: tudo vazio → `[]`; plano sem histórico → `[]`; 1.001 km restantes → nada, 1.000 → um aviso; enviado há 6 dias → nada, há 7 → aviso; vencimento criado a 5 dias → só o estágio 7; falha no envio → `notifications` continua vazia.
- [ ] **Step 2:** Ver falhar. **Step 3:** Implementar e ligar em `scheduled`. **Step 4:** Passar. **Step 5:** Commit.

### Task 10: Editar e apagar os últimos lançamentos

**Files:** Create `src/flows/edit.ts`, teste; Modify `router.ts`, `repo.ts`.

**Interfaces:** Produces `editFlow`; effects `updateEntry`, `deleteEntry` com `entity: "fueling" | "visit" | "odometer"`; `repo.listRecent(db, 5): Promise<RecentEntry[]>`.

`/ultimos` lista os 5 mais recentes por `created_at`. Editar: escolher o campo, digitar o valor (mesmos parsers), ver o resumo, confirmar. Em visita: data, km, oficina e valor; para trocar itens, apagar e lançar de novo. Apagar sempre pede confirmação.

- [ ] **Step 1:** Testes: editar o km de um abastecimento altera só o km; apagar uma visita remove os itens e reverte o `listPlanStatus`; apagar um registro que já não existe responde sem erro.
- [ ] **Step 2:** Ver falhar. **Step 3:** Implementar. **Step 4:** Passar. **Step 5:** Commit.

### Task 11: Exportação, backup e release v1.0.0

**Files:** Create `src/domain/csv.ts`, `test/domain/csv.test.ts`, `.github/workflows/release.yml`; Modify `jobs/daily.ts`, `bot.ts`, `README.md`.

**Interfaces:** Produces `toCsv(headers: string[], rows: (string | number | null)[][]): string`.

Formato para planilha brasileira: BOM UTF-8, separador `;`, vírgula decimal, datas `dd/mm/aaaa`. `/exportar` e o cron do dia 1 enviam `abastecimentos.csv`, `servicos.csv`, `km.csv`, `planos.csv` e `vencimentos.csv`.

- [ ] **Step 1:** Testes: campo com `;`, aspas ou quebra de linha é escapado; texto que começa com `=`, `+`, `-` ou `@` ganha `'` na frente; `runDaily` em `2027-01-01T12:00:00Z` envia cinco documentos, e em `2027-01-02` nenhum.
- [ ] **Step 2:** Ver falhar. **Step 3:** Implementar. **Step 4:** Passar. **Step 5:** Commit.
- [ ] **Step 6:** `release.yml`: em tag `v*`, `gh release create "$GITHUB_REF_NAME" --generate-notes`. README com comandos e link para `docs/setup.md`.
- [ ] **Step 7:** Merge, roteiro manual no bot de produção (um lançamento de cada tipo e `/exportar`, medindo de novo o `cpuTime` com `wrangler tail`), apagar os dados de teste por `/ultimos` e publicar a tag `v1.0.0`.
