import { Api, InlineKeyboard } from "grammy";
import type { BotOptions } from "../bot/bot.ts";
import { listNotifications, loadContext, markNotified } from "../db/repo.ts";
import { todayInSaoPaulo } from "../domain/date.ts";
import { buildReminders, type Reminder } from "../domain/reminders.ts";
import type { Env } from "../env.ts";
import { sendExport } from "./export.ts";

function keyboard(reminders: Reminder[], labels: Map<string, string>) {
  const dues = reminders.filter((r) => r.dueId);
  if (!dues.length) return undefined;
  return InlineKeyboard.from(
    dues.map((r) => [InlineKeyboard.text(`Paguei ${labels.get(r.dueId as string)}`, `paid:${r.dueId}`)]),
  );
}

export async function runDaily(env: Env, now: Date, options: Pick<BotOptions, "transformer"> = {}) {
  const api = new Api(env.BOT_TOKEN);
  if (options.transformer) api.config.use(options.transformer);
  const today = todayInSaoPaulo(now);
  await sendReminders(api, env, today);
  // backup mensal
  if (today.endsWith("-01")) await sendExport(api, env, env.ALLOWED_USER_ID);
}

async function sendReminders(api: Api, env: Env, today: string) {
  const [context, sent] = await Promise.all([loadContext(env.DB, today), listNotifications(env.DB)]);
  const reminders = buildReminders({
    today,
    currentKm: context.lastKm,
    lastKmDate: context.lastKmDate,
    plans: context.plans,
    dues: context.dues,
    sent,
  });
  if (!reminders.length) return;
  const labels = new Map(context.dues.map((d) => [d.id, d.label]));
  await api.sendMessage(env.ALLOWED_USER_ID, reminders.map((r) => r.text).join("\n"), {
    reply_markup: keyboard(reminders, labels),
  });
  // só depois do envio: se falhar, o aviso sai no dia seguinte
  await markNotified(
    env.DB,
    reminders.map((r) => r.key),
    today,
  );
}
