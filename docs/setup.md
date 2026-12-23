# Configuração

Os tokens nunca vão para o git nem para conversas: digite-os só nos prompts dos comandos abaixo.

## 1. Bots

No `@BotFather`, use `/newbot` duas vezes: um bot de produção e um de desenvolvimento.
Descubra o seu ID numérico enviando uma mensagem ao `@userinfobot`.

## 2. Cloudflare

```bash
npx wrangler login
```

```bash
npx wrangler d1 create porta-luvas
```

Copie o `database_id` mostrado para `wrangler.jsonc` (não é segredo).

```bash
npx wrangler secret put BOT_TOKEN
```

```bash
npx wrangler secret put WEBHOOK_SECRET
```

```bash
npx wrangler secret put ALLOWED_USER_ID
```

`WEBHOOK_SECRET` é um texto aleatório seu (letras e números); gere com `openssl rand -hex 32`.

## 3. Deploy automático

No painel da Cloudflare, crie um API token com permissão de editar Workers e D1. Depois:

```bash
gh secret set CLOUDFLARE_API_TOKEN
```

```bash
gh secret set CLOUDFLARE_ACCOUNT_ID
```

O merge na `main` aplica as migrações e publica o Worker.

## 4. Webhook (depois do primeiro deploy)

```bash
read -rs BOT_TOKEN && read -rs WEBHOOK_SECRET && export BOT_TOKEN WEBHOOK_SECRET
```

```bash
WEBHOOK_URL=https://porta-luvas.SEU-SUBDOMINIO.workers.dev/telegram node scripts/set-webhook.ts
```

## Desenvolvimento local

Copie `.dev.vars.example` para `.dev.vars` com o bot de desenvolvimento.

```bash
npm run db:migrate:local
```

```bash
npm run dev
```

Em outro terminal:

```bash
node --env-file=.dev.vars scripts/dev-poll.ts
```

## Medição de CPU

O plano gratuito permite 10 ms por requisição. Com `npx wrangler tail --format json`, anote o `cpuTime` de cinco mensagens aqui:

| Data | Mensagem | cpuTime (ms) |
|---|---|---|
| 2026-12-23 | produção, mensagens espaçadas (antes da otimização) | 16 a 22 |
| 2026-12-23 | produção, mensagens espaçadas (depois da otimização, v1.0.0) | 8 a 21 |

Depois disso, cada mensagem passou a fazer no máximo 4 idas ao D1 (eram 14), e o teste
`test/bot/database.test.ts` cobra esse limite. Em perfil local, o custo caiu de 7–14 ms para 3–4 ms.

O limite gratuito é de 10 ms: parte das mensagens ainda passa dele, sem falhas até aqui. Se o bot parar
de responder, procurar o erro `1102` no painel da Cloudflare. O cron diário ainda não foi medido.
