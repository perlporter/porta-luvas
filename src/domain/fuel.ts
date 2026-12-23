import type { Cents, Ml } from "./types.ts";

export type FuelingPoint = { id: string; km: number; volumeMl: Ml; totalCents: Cents; fullTank: boolean };

export type Segment = {
  fromId: string;
  toId: string;
  distanceKm: number;
  volumeMl: Ml;
  costCents: Cents;
  kmPerLiter: number;
  centsPerKm: number;
};

/** Consumo entre dois tanques cheios; os parciais do meio entram na soma. */
export function computeSegments(fuelings: FuelingPoint[]): Segment[] {
  const sorted = [...fuelings].sort((a, b) => a.km - b.km);
  const segments: Segment[] = [];
  let from: FuelingPoint | undefined;
  let volumeMl = 0;
  let costCents = 0;
  for (const f of sorted) {
    if (from) {
      volumeMl += f.volumeMl;
      costCents += f.totalCents;
    }
    if (!f.fullTank) continue;
    const distanceKm = from ? f.km - from.km : 0;
    if (from && distanceKm > 0) {
      segments.push({
        fromId: from.id,
        toId: f.id,
        distanceKm,
        volumeMl,
        costCents,
        kmPerLiter: distanceKm / (volumeMl / 1000),
        centsPerKm: costCents / distanceKm,
      });
    }
    from = f;
    volumeMl = 0;
    costCents = 0;
  }
  return segments;
}
