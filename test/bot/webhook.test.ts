import { env } from "cloudflare:workers";
import { beforeEach, expect, it } from "vitest";
import { createHarness } from "../harness.ts";

let bot: ReturnType<typeof createHarness>;
beforeEach(async () => {
  await env.DB.batch([
    env.DB.prepare("DELETE FROM sessions"),
    env.DB.prepare("DELETE FROM processed_updates"),
  ]);
  bot = createHarness();
});

it("recusa sem o segredo ou com o segredo errado", async () => {
  expect((await bot.send("/start", { secret: null })).status).toBe(401);
  expect((await bot.send("/start", { secret: "errado" })).status).toBe(401);
  expect(bot.sent).toEqual([]);
});

it("ignora outros usuários e grupos", async () => {
  expect((await bot.send("/start", { from: 7 })).status).toBe(200);
  expect((await bot.send("/start", { chatType: "group" })).status).toBe(200);
  expect(bot.sent).toEqual([]);
});

it("responde /start do dono com a lista de comandos", async () => {
  await bot.send("/start");
  expect(bot.sent).toHaveLength(1);
  expect(bot.sent[0]?.text).toContain("/abast");
});

it("responde uma única vez ao mesmo update", async () => {
  await bot.send("/start", { updateId: 500 });
  await bot.send("/start", { updateId: 500 });
  expect(bot.sent).toHaveLength(1);
});

it("/cancelar apaga a sessão", async () => {
  await env.DB.prepare("INSERT INTO sessions (chat_id, state, updated_at) VALUES (42, ?, '')")
    .bind(JSON.stringify({ flow: "x", state: {} }))
    .run();
  await bot.send("/cancelar");
  expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM sessions").first("n")).toBe(0);
});

it("texto solto sem sessão mostra a ajuda", async () => {
  await bot.send("oi");
  expect(bot.sent[0]?.text).toContain("/abast");
});
