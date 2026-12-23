import type { IsoDate } from "./types.ts";

const SAO_PAULO = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" });

export function todayInSaoPaulo(now: Date): IsoDate {
  return SAO_PAULO.format(now);
}

const DAY = 86_400_000;
const utc = (d: IsoDate) => Date.parse(`${d}T00:00:00Z`);
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

const build = (year: number, month: number, day: number): IsoDate | null => {
  const date = iso(Date.UTC(year, month - 1, day));
  return date === `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}` ? date : null;
};

/** Aceita hoje, ontem, dd/mm e dd/mm/aaaa. Sem ano, escolhe o passado ou o futuro mais próximo. */
export function parseDate(s: string, today: IsoDate, prefer: "past" | "future"): IsoDate | null {
  const t = s.trim().toLowerCase();
  if (t === "hoje") return today;
  if (t === "ontem") return iso(utc(today) - DAY);
  const m = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/.exec(t);
  if (!m) return null;
  const [day, month] = [Number(m[1]), Number(m[2])];
  if (m[3]) return build(Number(m[3]), month, day);
  const year = Number(today.slice(0, 4));
  const same = build(year, month, day);
  if (same && (prefer === "past" ? same <= today : same >= today)) return same;
  return build(prefer === "past" ? year - 1 : year + 1, month, day);
}

export function addMonths(d: IsoDate, n: number): IsoDate {
  const [year, month, day] = d.split("-").map(Number) as [number, number, number];
  const lastDay = new Date(Date.UTC(year, month - 1 + n + 1, 0)).getUTCDate();
  return iso(Date.UTC(year, month - 1 + n, Math.min(day, lastDay)));
}

export const daysBetween = (from: IsoDate, to: IsoDate): number => Math.round((utc(to) - utc(from)) / DAY);

export const formatDate = (d: IsoDate): string => d.split("-").reverse().join("/");
