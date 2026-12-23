import { env } from "cloudflare:workers";
import type { Transformer } from "grammy";
import { expect, it } from "vitest";
import { runDaily } from "../../src/jobs/daily.ts";
import { createHarness } from "../harness.ts";

const documents: string[] = [];
const api: Transformer = async (_prev, method, payload) => {
  if (method === "sendDocument") {
    documents.push((payload as { document: { filename: string } }).document.filename);
  }
  return { ok: true, result: true as never };
};
const FILES = ["abastecimentos.csv", "servicos.csv", "km.csv", "planos.csv", "vencimentos.csv"];

it("envia o backup só no dia 1", async () => {
  await runDaily(env, new Date("2027-01-02T12:00:00Z"), { transformer: api });
  expect(documents).toEqual([]);
  await runDaily(env, new Date("2027-01-01T12:00:00Z"), { transformer: api });
  expect(documents).toEqual(FILES);
});

it("/exportar envia os cinco arquivos ao dono", async () => {
  const bot = createHarness();
  await bot.send("/exportar");
  expect(bot.documents).toEqual(FILES);
});
