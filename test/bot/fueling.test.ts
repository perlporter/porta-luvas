import { env } from "cloudflare:workers";
import { expect, it } from "vitest";
import { createHarness } from "../harness.ts";

it("dois toques em Confirmar gravam um único abastecimento", async () => {
  const bot = createHarness();
  await bot.send("/abast 98500 45,2 289,90");
  await bot.press("full:yes");
  await bot.press("confirm");
  await bot.press("confirm");
  const row = await env.DB.prepare("SELECT COUNT(*) AS n, MAX(created_by) AS by FROM fuelings").first();
  expect(row).toEqual({ n: 1, by: 42 });
  expect(bot.last().text).toBe("Nada para confirmar.");
  expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM sessions").first("n")).toBe(0);
});
