import { env } from "cloudflare:workers";
import { expect, it } from "vitest";
import { listOpenDues } from "../../src/db/repo.ts";
import { createHarness } from "../harness.ts";

it("Paguei tira o vencimento da lista", async () => {
  const bot = createHarness();
  await bot.send("/vencimento ipva 15/01/2027 1850,00");
  await bot.press("confirm");
  const [due] = await listOpenDues(env.DB);
  expect(due).toMatchObject({ kind: "ipva", dueDate: "2027-01-15", amountCents: 185000 });
  await bot.press(`paid:${due?.id}`);
  expect(await listOpenDues(env.DB)).toEqual([]);
});
