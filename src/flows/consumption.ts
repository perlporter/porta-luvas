import { computeSegments } from "../domain/fuel.ts";
import { done, money, number } from "./common.ts";
import type { Flow } from "./types.ts";

export const consumptionFlow: Flow<never> = {
  start(_args, ctx) {
    const segments = computeSegments(ctx.fuelings);
    const last = segments.at(-1);
    if (!last) return done("Preciso de pelo menos dois tanques cheios para calcular o consumo.");
    const sum = (key: "distanceKm" | "volumeMl" | "costCents") => segments.reduce((t, s) => t + s[key], 0);
    const line = (kmPerLiter: number, centsPerKm: number) =>
      `${number(kmPerLiter, 1)} km/l · ${money(centsPerKm)}/km`;
    return done(
      [
        `Último tanque: ${line(last.kmPerLiter, last.centsPerKm)} (${number(last.distanceKm)} km)`,
        `Média: ${line(sum("distanceKm") / (sum("volumeMl") / 1000), sum("costCents") / sum("distanceKm"))}`,
      ].join("\n"),
    );
  },
  handle: () => done(""),
};
