import { env } from "cloudflare:workers";
import { expect, it } from "vitest";
import { listPlanStatus, listRecent } from "../../src/db/repo.ts";
import { createHarness } from "../harness.ts";

it("editar o km muda só o km; apagar a visita remove itens e reverte o plano", async () => {
  const bot = createHarness();
  await bot.send("/servico 98500 450,00 Oficina Teste; óleo");
  await bot.press("confirm");
  const [visit] = await listRecent(env.DB, 5);
  await bot.send("/ultimos");
  await bot.press(`entry:${visit?.id}`);
  await bot.press("edit");
  await bot.press("field:km");
  await bot.send("98600");
  await bot.press("confirm");
  expect(await env.DB.prepare("SELECT km, shop, total_cents FROM service_visits").first()).toEqual({
    km: 98600,
    shop: "Oficina Teste",
    total_cents: 45000,
  });
  await bot.send("/ultimos");
  await bot.press(`entry:${visit?.id}`);
  await bot.press("delete");
  await bot.press("confirm");
  expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM service_items").first("n")).toBe(0);
  expect((await listPlanStatus(env.DB)).find((p) => p.id === "oil")?.lastKm).toBeNull();
});
