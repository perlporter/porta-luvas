import { addMonths, daysBetween, formatDate } from "./date.ts";
import type { Due, IsoDate, PlanStatus } from "./types.ts";

export type Reminder = { key: string; text: string; dueId?: string };

type Input = {
  today: IsoDate;
  currentKm: number | null;
  lastKmDate: IsoDate | null;
  plans: PlanStatus[];
  dues: Due[];
  sent: Map<string, IsoDate>;
};

const km = (n: number) => n.toLocaleString("pt-BR");

function maintenance(plan: PlanStatus, input: Input): Reminder | null {
  const { today, currentKm } = input;
  const reasons: string[] = [];
  if (plan.intervalKm && plan.lastKm !== null && currentKm !== null) {
    const left = plan.lastKm + plan.intervalKm - currentKm;
    if (left <= 1000) reasons.push(left < 0 ? `passou ${km(-left)} km` : `faltam ${km(left)} km`);
  }
  if (plan.intervalMonths && plan.lastDate) {
    const limit = addMonths(plan.lastDate, plan.intervalMonths);
    if (daysBetween(today, limit) <= 30) {
      reasons.push(`${limit < today ? "venceu" : "vence"} em ${formatDate(limit)}`);
    }
  }
  if (!reasons.length) return null;
  return {
    key: `plan:${plan.id}:${plan.lastDate}:${plan.lastKm}`,
    text: `🔧 ${plan.name}: ${reasons.join(", ")}`,
  };
}

function dueReminder(due: Due, today: IsoDate): Reminder | null {
  const days = daysBetween(today, due.dueDate);
  if (days > 30) return null;
  const stage = days < 0 ? "late" : days <= 1 ? "1" : days <= 7 ? "7" : "30";
  const when = days < 0 ? "venceu" : days === 0 ? "vence hoje," : "vence";
  return {
    key: `due:${due.id}:${stage}`,
    text: `📅 ${due.label} ${when} ${formatDate(due.dueDate)}`,
    dueId: due.id,
  };
}

export function buildReminders(input: Input): Reminder[] {
  const { today, lastKmDate, sent } = input;
  const reminders: (Reminder | null)[] = [
    ...input.dues.map((d) => dueReminder(d, today)),
    ...input.plans.map((p) => maintenance(p, input)),
    lastKmDate && daysBetween(lastKmDate, today) > 30
      ? { key: "km", text: "🛣️ Há mais de 30 dias sem o km. Envie /km <valor>." }
      : null,
  ];
  return reminders.filter((r): r is Reminder => {
    if (!r) return false;
    const last = sent.get(r.key);
    if (!last) return true;
    // estágios 30, 7 e 1 saem uma vez; o resto repete a cada 7 dias
    return !/^due:.*:(30|7|1)$/.test(r.key) && daysBetween(last, today) >= 7;
  });
}
