import { expect, it } from "vitest";
import { computeSegments } from "../../src/domain/fuel.ts";

const f = (id: string, km: number, volumeMl: number, totalCents: number, fullTank: boolean) => ({
  id,
  km,
  volumeMl,
  totalCents,
  fullTank,
});

it("calcula entre tanques cheios, somando parciais, mesmo fora de ordem", () => {
  const segments = computeSegments([
    f("c", 1500, 30000, 18000, true),
    f("a", 1000, 40000, 24000, true),
    f("b", 1200, 20000, 12000, false),
  ]);
  expect(segments).toHaveLength(1);
  expect(segments[0]).toMatchObject({
    fromId: "a",
    toId: "c",
    distanceKm: 500,
    volumeMl: 50000,
    costCents: 30000,
    kmPerLiter: 10,
    centsPerKm: 60,
  });
});

it("não calcula com um só tanque cheio nem com distância zero", () => {
  expect(computeSegments([f("a", 1000, 40000, 24000, true)])).toEqual([]);
  expect(computeSegments([f("a", 1000, 40000, 24000, true), f("b", 1000, 5000, 3000, true)])).toEqual([]);
});
