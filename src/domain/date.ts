import type { IsoDate } from "./types.ts";

export function todayInSaoPaulo(now: Date): IsoDate {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(now);
}
