import { type Bot, webhookCallback } from "grammy";
import { Hono } from "hono";
import { type BotOptions, createBot } from "./bot/bot.ts";
import type { Env } from "./env.ts";

export function createApp(options: BotOptions = {}) {
  const app = new Hono<{ Bindings: Env }>();
  let bot: Bot | undefined;

  app.get("/health", (c) => c.text("ok"));
  // só a mensagem: o objeto de erro do grammY carrega o token do bot
  app.onError((error, c) => {
    console.error(`${error.name}: ${error.message}`);
    return c.text("erro", 500);
  });
  app.post("/telegram", (c) => {
    // sem o segredo, o grammY deixaria de conferir o cabeçalho
    if (!c.env.BOT_TOKEN || !c.env.WEBHOOK_SECRET || !c.env.ALLOWED_USER_ID) {
      return c.text("não configurado", 500);
    }
    bot ??= createBot(c.env, options);
    return webhookCallback(bot, "hono", { secretToken: c.env.WEBHOOK_SECRET })(c);
  });
  return app;
}
