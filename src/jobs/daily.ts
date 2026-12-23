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
  // independentes: a falha de um não impede o outro
  const results = await Promise.allSettled([sendReminders(api, env, today), sendBackup(api, env, today)]);
  const failed = results.find((r) => r.status === "rejected");
  if (failed) throw failed.reason;
}

/** Uma vez por mês; se falhar, tenta de novo nos dias seguintes, até o dia 7. */
async function sendBackup(api: Api, env: Env, today: string) {
  const key = `backup:${today.slice(0, 7)}`;
  if (Number(today.slice(8)) > 7 || (await listNotifications(env.DB)).has(key)) return;
  await sendExport(api, env, env.ALLOWED_USER_ID);
  await markNotified(env.DB, [key], today);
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
