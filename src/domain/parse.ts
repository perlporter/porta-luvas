import type { Cents, Ml } from "./types.ts";

const THOUSANDS = /^\d{1,3}(\.\d{3})+$/;

export function parseKm(s: string): number | null {
  const t = s.trim().replace(/\s*km$/i, "");
  if (!/^\d+$/.test(t) && !THOUSANDS.test(t)) return null;
  const km = Number(t.replaceAll(".", ""));
  return km <= 5_000_000 ? km : null;
}

/** Com vírgula, os pontos são de milhar; sem vírgula, o ponto é decimal. */
function decimal(t: string): number | null {
  if (/^(\d+|\d{1,3}(\.\d{3})+),\d+$/.test(t)) return Number(t.replaceAll(".", "").replace(",", "."));
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : null;
}

export function parseVolume(s: string): Ml | null {
  const value = decimal(s.trim().replace(/\s*(l|litros?)$/i, ""));
  return value !== null && value > 0 && value < 1000 ? Math.round(value * 1000) : null;
}

export function parseMoney(s: string): Cents | null {
  const t = s.trim().replace(/^r\$\s*/i, "");
  // "1.850" em dinheiro é mil oitocentos e cinquenta
  const value = THOUSANDS.test(t) ? Number(t.replaceAll(".", "")) : decimal(t);
  return value !== null && value < 10_000_000 ? Math.round(value * 100) : null;
}
