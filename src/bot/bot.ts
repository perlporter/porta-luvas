import { Bot, type Context, InlineKeyboard, type Transformer } from "grammy";
import { applyResult, findUpdate, loadContext, loadSession, markDelivered, type Outbox } from "../db/repo.ts";
import { todayInSaoPaulo } from "../domain/date.ts";
import type { Env } from "../env.ts";
import { route } from "../flows/router.ts";
import type { Input, Reply } from "../flows/types.ts";
import { sendExport } from "../jobs/export.ts";
import { isOwner } from "./auth.ts";

export type BotOptions = { transformer?: Transformer; now?: () => Date };

function toInput(ctx: Context): Input | null {
  if (ctx.callbackQuery?.data !== undefined) return { kind: "button", data: ctx.callbackQuery.data };
  const text = ctx.message?.text?.trim();
  if (!text) return null;
  const command = /^\/([a-z_]+)(?:@\w+)?(?:\s+([\s\S]*))?$/i.exec(text);
  if (!command) return { kind: "text", text };
  return { kind: "command", name: (command[1] as string).toLowerCase(), args: command[2]?.trim() ?? "" };
}

export function toMarkup(reply: Reply): InlineKeyboard | undefined {
  if (!reply.buttons) return undefined;
  return InlineKeyboard.from(
    reply.buttons.map((row) => row.map((b) => InlineKeyboard.text(b.label, b.data))),
  );
}

export function createBot(env: Env, options: BotOptions = {}): Bot {
  const bot = new Bot(env.BOT_TOKEN);
  if (options.transformer) bot.api.config.use(options.transformer);
  const now = options.now ?? (() => new Date());

  bot.use(async (ctx) => {
    if (!isOwner(ctx.from?.id, ctx.chat?.type, env.ALLOWED_USER_ID)) return;
    const input = toInput(ctx);
    if (!input || !ctx.chat || !ctx.from) return;
    // um botão antigo faz o Telegram recusar a confirmação; isso não pode travar o lançamento
    if (ctx.callbackQuery) await ctx.answerCallbackQuery().catch(() => {});

    const chatId = ctx.chat.id;
    const updateId = ctx.update.update_id;
    const deliver = async (outbox: Outbox) => {
      for (const reply of outbox.replies) await ctx.reply(reply.text, { reply_markup: toMarkup(reply) });
      if (outbox.export) await sendExport(ctx.api, env, chatId);
      await markDelivered(env.DB, updateId);
    };

    const pending = await findUpdate(env.DB, updateId);
    if (pending !== undefined) {
      if (pending) await deliver(pending);
      return;
    }
    const moment = now();
    const [session, context] = await Promise.all([
      loadSession(env.DB, chatId),
      loadContext(env.DB, todayInSaoPaulo(moment)),
    ]);
    const result = route(session, input, context);
    await deliver(await applyResult(env.DB, { updateId, chatId, userId: ctx.from.id, now: moment, result }));
  });

  return bot;
}
