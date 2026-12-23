import { env } from "cloudflare:workers";
import { beforeEach, expect, it } from "vitest";
import { createApp } from "../../src/app.ts";
import { listPlanStatus } from "../../src/db/repo.ts";
import { createHarness } from "../harness.ts";

const count = (table: string) => env.DB.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first("n");

beforeEach(async () => {
  await env.DB.batch(
    ["sessions", "fuelings", "odometer_readings", "service_visits"].map((t) =>
      env.DB.prepare(`DELETE FROM ${t}`),
    ),
  );
});

it("botão expirado não impede de salvar", async () => {
  const bot = createHarness();
  await bot.send("/km 98500");
  bot.failNext("answerCallbackQuery");
  expect((await bot.press("confirm")).status).toBe(200);
  expect(await count("odometer_readings")).toBe(1);
});

it("resposta que falhou é reenviada quando o Telegram repete o update", async () => {
  const bot = createHarness();
  await bot.send("/km 98500");
  bot.failNext("sendMessage");
  expect((await bot.press("confirm", { updateId: 900 })).status).toBe(500);
  expect((await bot.press("confirm", { updateId: 900 })).status).toBe(200);
  expect(bot.last().text).toBe("Km registrado.");
  expect(await count("odometer_readings")).toBe(1);
  const sent = bot.sent.length;
  await bot.press("confirm", { updateId: 900 });
  expect(bot.sent).toHaveLength(sent);
});

it("Confirmar de uma mensagem antiga não apaga outro registro", async () => {
  const bot = createHarness();
  for (const km of ["98000", "98500"]) {
    await bot.send(`/km ${km}`);
    await bot.press("confirm");
  }
  await bot.send("/ultimos");
  const [first, second] = bot.last().buttons as [string, string];
  await bot.press(first);
  await bot.press("delete");
  const old = bot.last().buttons[0] as string;
  await bot.press(second);
  await bot.press("delete");
  await bot.press(old);
  expect(bot.last().text).toContain("mensagem antiga");
  expect(await count("odometer_readings")).toBe(2);
});

it("a lista de planos continua valendo depois de salvar um", async () => {
  const bot = createHarness();
  await bot.send("/planos");
  await bot.press("plan:oil");
  await bot.press("baseline");
  await bot.send("90000 10/01/2026");
  await bot.press("plan:coolant");
  expect(bot.last().text).toContain("Fluido de arrefecimento");
});

it("a última execução informada depois vale sobre uma visita mais antiga", async () => {
  const bot = createHarness();
  await bot.send("/servico 98500 100 Oficina; óleo");
  await bot.press("date");
  await bot.send("01/02/2026");
  await bot.press("confirm");
  await bot.send("/planos");
  await bot.press("plan:oil");
  await bot.press("baseline");
  await bot.send("110000 20/12/2026");
  const oil = (await listPlanStatus(env.DB)).find((p) => p.id === "oil");
  expect(oil).toMatchObject({ lastDate: "2026-12-20", lastKm: 110000 });
});

it("recusa o webhook quando o segredo não está configurado", async () => {
  const res = await createApp().request(
    "/telegram",
    { method: "POST", body: "{}" },
    { ...env, WEBHOOK_SECRET: "" },
  );
  expect(res.status).toBe(500);
});

it("erro no webhook não registra o token", async () => {
  const logged: unknown[] = [];
  const original = console.error;
  console.error = (...args: unknown[]) => logged.push(...args);
  const bot = createHarness();
  bot.failNext("sendMessage");
  await bot.send("/start");
  console.error = original;
  expect(logged.length).toBeGreaterThan(0);
  expect(logged.every((entry) => typeof entry === "string" && !entry.includes("test-token"))).toBe(true);
});
