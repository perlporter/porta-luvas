import { expect, it } from "vitest";
import { buildReminders } from "../../src/domain/reminders.ts";
import type { Due, PlanStatus } from "../../src/domain/types.ts";

const today = "2026-12-23";
const base = {
  today,
  currentKm: null,
  lastKmDate: null,
  plans: [],
  dues: [],
  sent: new Map<string, string>(),
};
const plan: PlanStatus = {
  id: "oil",
  name: "Óleo",
  intervalKm: 10000,
  intervalMonths: null,
  lastDate: "2026-06-01",
  lastKm: 90000,
};
const due = (dueDate: string): Due => ({ id: "d1", kind: "ipva", label: "IPVA", dueDate, amountCents: null });
const keys = (input: object) => buildReminders({ ...base, ...input }).map((r) => r.key);

it("banco vazio ou plano sem histórico não avisa", () => {
  expect(keys({})).toEqual([]);
  expect(
    keys({ plans: [{ ...plan, lastDate: null, lastKm: null }], currentKm: 500000, lastKmDate: today }),
  ).toEqual([]);
});

it("avisa a partir de 1.000 km antes", () => {
  expect(keys({ plans: [plan], currentKm: 98999, lastKmDate: today })).toEqual([]);
  expect(keys({ plans: [plan], currentKm: 99000, lastKmDate: today })).toEqual(["plan:oil:2026-06-01:90000"]);
});

it("avisa a partir de 30 dias antes do prazo em meses", () => {
  const monthly = { ...plan, intervalKm: null, intervalMonths: 12 };
  expect(keys({ plans: [{ ...monthly, lastDate: "2026-01-22" }] })).toHaveLength(1);
  expect(keys({ plans: [{ ...monthly, lastDate: "2026-01-23" }] })).toEqual([]);
});

it("repete só depois de 7 dias", () => {
  const input = { plans: [plan], currentKm: 99500, lastKmDate: today };
  const key = "plan:oil:2026-06-01:90000";
  expect(keys({ ...input, sent: new Map([[key, "2026-12-17"]]) })).toEqual([]);
  expect(keys({ ...input, sent: new Map([[key, "2026-12-16"]]) })).toEqual([key]);
});

it("envia cada estágio do vencimento uma vez e depois semanalmente se vencer", () => {
  expect(keys({ dues: [due("2027-01-23")] })).toEqual([]);
  expect(keys({ dues: [due("2027-01-22")] })).toEqual(["due:d1:30"]);
  expect(keys({ dues: [due("2026-12-28")] })).toEqual(["due:d1:7"]);
  expect(keys({ dues: [due("2026-12-24")] })).toEqual(["due:d1:1"]);
  expect(keys({ dues: [due("2026-12-28")], sent: new Map([["due:d1:7", "2026-12-01"]]) })).toEqual([]);
  expect(keys({ dues: [due("2026-12-20")] })).toEqual(["due:d1:late"]);
  expect(keys({ dues: [due("2026-12-20")], sent: new Map([["due:d1:late", "2026-12-20"]]) })).toEqual([]);
});

it("pede o km depois de 30 dias sem informação", () => {
  expect(keys({ currentKm: 1, lastKmDate: "2026-11-23" })).toEqual([]);
  expect(keys({ currentKm: 1, lastKmDate: "2026-11-22" })).toEqual(["km"]);
});
