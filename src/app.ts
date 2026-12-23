import { type Bot, webhookCallback } from "grammy";
import { Hono } from "hono";
import { type BotOptions, createBot } from "./bot/bot.ts";
import type { Env } from "./env.ts";

export function createApp(options: BotOptions = {}) {
  const app = new Hono<{ Bindings: Env }>();
  let bot: Bot | undefined;

  app.get("/health", (c) => c.text("ok"));
  app.post("/telegram", (c) => {
    bot ??= createBot(c.env, options);
    return webhookCallback(bot, "hono", { secretToken: c.env.WEBHOOK_SECRET })(c);
  });
  return app;
}
