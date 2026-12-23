import { env } from "cloudflare:workers";
import type { Transformer } from "grammy";
import { beforeEach, expect, it } from "vitest";
import { runDaily } from "../../src/jobs/daily.ts";
import { createHarness } from "../harness.ts";

const documents: string[] = [];
let down: string | null = null;
const api: Transformer = async (_prev, method, payload) => {
  if (method === down) return { ok: false, error_code: 502, description: "falha" } as never;
  if (method === "sendDocument") {
    documents.push((payload as { document: { filename: string } }).document.filename);
  }
  return { ok: true, result: true as never };
};
const FILES = ["abastecimentos.csv", "servicos.csv", "km.csv", "planos.csv", "vencimentos.csv"];
const run = (date: string) => runDaily(env, new Date(`${date}T12:00:00Z`), { transformer: api });

beforeEach(async () => {
  documents.length = 0;
  down = null;
  await env.DB.batch([env.DB.prepare("DELETE FROM notifications"), env.DB.prepare("DELETE FROM due_dates")]);
});

it("envia o backup uma vez no começo do mês", async () => {
  await run("2027-01-08");
  expect(documents).toEqual([]);
  await run("2027-02-01");
  await run("2027-02-02");
  expect(documents).toEqual(FILES);
});

it("backup que falhou sai no dia seguinte", async () => {
  down = "sendDocument";
  await expect(run("2027-03-01")).rejects.toThrow();
  down = null;
  await run("2027-03-02");
  expect(documents).toEqual(FILES);
});

it("falha no lembrete não impede o backup", async () => {
  await env.DB.prepare(
    "INSERT INTO due_dates (id, vehicle_id, kind, label, due_date, created_by) VALUES ('d9','default','ipva','IPVA','2027-04-05',42)",
  ).run();
  down = "sendMessage";
  await expect(run("2027-04-01")).rejects.toThrow();
  expect(documents).toEqual(FILES);
});

it("/exportar envia os cinco arquivos ao dono", async () => {
  const bot = createHarness();
  await bot.send("/exportar");
  expect(bot.documents).toEqual(FILES);
});
