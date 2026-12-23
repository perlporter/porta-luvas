import { env } from "cloudflare:workers";
import { expect, it } from "vitest";
import { listPlanStatus } from "../../src/db/repo.ts";
import { createHarness } from "../harness.ts";

const oil = async () => (await listPlanStatus(env.DB)).find((p) => p.id === "oil");

it("o plano usa a visita mais recente e volta à baseline quando ela é apagada", async () => {
  await env.DB.prepare(
    "UPDATE maintenance_plans SET baseline_date = '2026-01-10', baseline_km = 90000 WHERE id = 'oil'",
  ).run();
  const bot = createHarness();
  await bot.send("/servico 98500 450,00 Oficina Teste; óleo");
  await bot.press("confirm");
  expect(await oil()).toMatchObject({ lastDate: "2026-12-23", lastKm: 98500 });
  await env.DB.prepare("DELETE FROM service_visits").run();
  expect(await oil()).toMatchObject({ lastDate: "2026-01-10", lastKm: 90000 });
  expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM service_items").first("n")).toBe(0);
});
