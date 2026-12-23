import { expect, it } from "vitest";
import type { PlanStatus } from "../../src/domain/types.ts";
import { run } from "./run.ts";

const plan = (id: string, name: string): PlanStatus => ({
  id,
  name,
  intervalKm: 10000,
  intervalMonths: 12,
  lastDate: null,
  lastKm: null,
});
const plans = [plan("oil", "Óleo e filtro de óleo"), plan("air-filter", "Filtro de ar")];

it("linha única casa itens com planos sem acento", () => {
  const r = run(["/servico 98500 450,00 Oficina Teste; oleo e filtro de oleo, palheta=35,00", "[confirm]"], {
    plans,
  });
  expect(r.effects).toEqual([
    {
      type: "saveVisit",
      data: {
        date: "2026-12-23",
        km: 98500,
        shop: "Oficina Teste",
        totalCents: 45000,
        items: [
          { description: "Óleo e filtro de óleo", planId: "oil", costCents: null },
          { description: "palheta", planId: null, costCents: 3500 },
        ],
      },
    },
  ]);
});

it("passo a passo com botões e texto livre", () => {
  const r = run(
    [
      "/servico",
      "98500",
      "Oficina Teste",
      "[item:air-filter]",
      "palheta",
      "[items:done]",
      "120",
      "[confirm]",
    ],
    { plans },
  );
  expect(r.effects[0]).toMatchObject({
    type: "saveVisit",
    data: { totalCents: 12000, items: [{ planId: "air-filter" }, { planId: null }] },
  });
});

it("não conclui sem itens", () => {
  const r = run(["/servico", "98500", "Oficina Teste", "[items:done]"], { plans });
  expect(r.text).toContain("pelo menos um item");
});

it("recusa intervalo vazio nos dois campos", () => {
  const r = run(["/planos", "[plan:oil]", "[interval]", "- -"], { plans });
  expect(r.effects).toEqual([]);
  expect(r.text).toContain("pelo menos um");
});

it("edita intervalo, baseline, cria e apaga planos", () => {
  expect(run(["/planos", "[plan:oil]", "[interval]", "8000 6"], { plans }).effects).toEqual([
    { type: "savePlan", id: "oil", data: { intervalKm: 8000, intervalMonths: 6 } },
  ]);
  expect(run(["/planos", "[plan:oil]", "[baseline]", "95.000 10/06/2026"], { plans }).effects).toEqual([
    { type: "savePlan", id: "oil", data: { baselineKm: 95000, baselineDate: "2026-06-10" } },
  ]);
  expect(run(["/planos", "[plan:new]", "Palhetas", "- 12"], { plans }).effects).toEqual([
    { type: "savePlan", id: null, data: { name: "Palhetas", intervalKm: null, intervalMonths: 12 } },
  ]);
  expect(run(["/planos", "[plan:oil]", "[delete]", "[confirm]"], { plans }).effects).toEqual([
    { type: "deletePlan", id: "oil" },
  ]);
  expect(run(["/planos"], { plans }).text).toContain("sem registro");
});
