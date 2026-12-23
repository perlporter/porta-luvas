// Uso: BOT_TOKEN=... WEBHOOK_SECRET=... WEBHOOK_URL=https://.../telegram node scripts/set-webhook.ts
import { Api } from "grammy";
import { COMMANDS } from "../src/flows/commands.ts";
import { safeError } from "./safe-error.ts";

const { BOT_TOKEN, WEBHOOK_SECRET, WEBHOOK_URL } = process.env;
if (!BOT_TOKEN || !WEBHOOK_SECRET || !WEBHOOK_URL) {
  console.error("Defina BOT_TOKEN, WEBHOOK_SECRET e WEBHOOK_URL.");
  process.exit(1);
}

const api = new Api(BOT_TOKEN);
try {
  // uma conexão por vez: evita duas mensagens mexendo na mesma sessão
  await api.setWebhook(WEBHOOK_URL, { secret_token: WEBHOOK_SECRET, max_connections: 1 });
  await api.setMyCommands(COMMANDS);
  console.log("Webhook e comandos configurados.");
} catch (error) {
  console.error(safeError(error));
  process.exit(1);
}
