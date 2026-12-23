// Repassa as mensagens do bot de DESENVOLVIMENTO ao `wrangler dev`, sem túnel.
// Uso: node --env-file=.dev.vars scripts/dev-poll.ts
import { Api } from "grammy";
import { safeError } from "./safe-error.ts";

const { BOT_TOKEN, WEBHOOK_SECRET, LOCAL_URL = "http://localhost:8787/telegram" } = process.env;
if (!BOT_TOKEN || !WEBHOOK_SECRET) {
  console.error("Defina BOT_TOKEN e WEBHOOK_SECRET em .dev.vars.");
  process.exit(1);
}

const api = new Api(BOT_TOKEN);
try {
  await api.deleteWebhook();
  let offset = 0;
  for (;;) {
    for (const update of await api.getUpdates({ offset, timeout: 30 })) {
      const res = await fetch(LOCAL_URL, {
        method: "POST",
        headers: { "content-type": "application/json", "X-Telegram-Bot-Api-Secret-Token": WEBHOOK_SECRET },
        body: JSON.stringify(update),
      });
      console.log(update.update_id, res.status);
      offset = update.update_id + 1;
    }
  }
} catch (error) {
  console.error(safeError(error));
  process.exit(1);
}
