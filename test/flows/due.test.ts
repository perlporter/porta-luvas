import { expect, it } from "vitest";
import type { Due } from "../../src/domain/types.ts";
import { run } from "./run.ts";

const due: Due = { id: "d1", kind: "ipva", label: "IPVA", dueDate: "2027-01-15", amountCents: 185000 };

it("linha única gera o vencimento", () => {
  expect(run(["/vencimento ipva 15/01/2027 1850,00", "[confirm]"]).effects).toEqual([
    { type: "saveDue", data: { kind: "ipva", label: "IPVA", dueDate: "2027-01-15", amountCents: 185000 } },
  ]);
});

it("passo a passo, tipo outro e sem valor", () => {
  const r = run(["/vencimento", "[kind:other]", "Vistoria", "10/02", "[skip]", "[confirm]"]);
  expect(r.effects).toEqual([
    { type: "saveDue", data: { kind: "other", label: "Vistoria", dueDate: "2027-02-10", amountCents: null } },
  ]);
});

it("lista com Paguei e Apagar; apagar pede confirmação", () => {
  expect(run(["/vencimentos"], { dues: [due] }).buttons).toEqual(["paid:d1", "del:d1"]);
  expect(run(["[del:d1]"], { dues: [due] }).effects).toEqual([]);
  expect(run(["[delyes:d1]"], { dues: [due] }).effects).toEqual([{ type: "deleteDue", id: "d1" }]);
});

it("Paguei marca uma vez e repetir não dá erro", () => {
  expect(run(["[paid:d1]"], { dues: [due] }).effects).toEqual([
    { type: "payDue", id: "d1", paidAt: "2026-12-23" },
  ]);
  const again = run(["[paid:d1]"], { dues: [] });
  expect(again.effects).toEqual([]);
  expect(again.text).toContain("não está em aberto");
});

it("tocar em Paguei no meio de outro lançamento não perde a sessão", () => {
  const r = run(["/abast", "[paid:d1]"], { dues: [due] });
  expect(r.session?.flow).toBe("fueling");
});
