import { expect, it } from "vitest";
import type { RecentEntry } from "../../src/domain/types.ts";
import { run } from "./run.ts";

const recent: RecentEntry[] = [
  { entity: "fueling", id: "f1", date: "2026-12-20", km: 98000, totalCents: 28990 },
];

it("edita só o campo escolhido", () => {
  const r = run(["/ultimos", "[entry:f1]", "[edit]", "[field:km]", "98.100", "[confirm]"], { recent });
  expect(r.effects).toEqual([{ type: "updateEntry", entity: "fueling", id: "f1", changes: { km: 98100 } }]);
});

it("apagar pede confirmação", () => {
  expect(run(["/ultimos", "[entry:f1]", "[delete]"], { recent }).effects).toEqual([]);
  expect(run(["/ultimos", "[entry:f1]", "[delete]", "[confirm]"], { recent }).effects).toEqual([
    { type: "deleteEntry", entity: "fueling", id: "f1" },
  ]);
});

it("registro que já não existe responde sem erro", () => {
  const r = run(["/ultimos", "[entry:sumiu]"], { recent });
  expect(r.text).toContain("já não existe");
  expect(r.effects).toEqual([]);
});
