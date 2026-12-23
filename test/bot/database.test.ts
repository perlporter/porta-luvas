import { env } from "cloudflare:workers";
import { beforeEach, expect, it } from "vitest";
import { createHarness } from "../harness.ts";

/** D1 que conta as idas ao banco: cada uma custa CPU, e o plano gratuito dá 10 ms. */
function counting() {
  const count = { calls: 0 };
  const real = new WeakMap<object, D1PreparedStatement>();
  const wrap = (statement: D1PreparedStatement): D1PreparedStatement => {
    const proxy = new Proxy(statement, {
      get(target, key) {
        const value = Reflect.get(target, key);
        if (typeof value !== "function") return value;
        if (key === "bind") return (...args: unknown[]) => wrap(target.bind(...args));
        return (...args: unknown[]) => {
          count.calls++;
          return value.apply(target, args);
        };
      },
    });
    real.set(proxy, statement);
    return proxy;
  };
  const DB = {
    prepare: (sql: string) => wrap(env.DB.prepare(sql)),
    batch: (statements: D1PreparedStatement[]) => {
      count.calls++;
      return env.DB.batch(statements.map((s) => real.get(s) ?? s));
    },
  } as unknown as D1Database;
  return { count, bindings: { ...env, DB } };
}

const calls = async (command: string) => {
  const { count, bindings } = counting();
  await createHarness(undefined, bindings).send(command);
  return count.calls;
};

beforeEach(async () => {
  await env.DB.batch(["sessions", "fuelings", "due_dates"].map((t) => env.DB.prepare(`DELETE FROM ${t}`)));
});

it("cada mensagem faz poucas idas ao banco", async () => {
  for (const command of ["/start", "/consumo", "/planos", "/ultimos", "/abast"]) {
    expect({ command, calls: await calls(command) }).toEqual({ command, calls: expect.any(Number) });
    expect(await calls(command)).toBeLessThanOrEqual(4);
  }
});

it("cada comando continua recebendo os dados de que precisa", async () => {
  const bot = createHarness();
  await bot.send("/abast 1000 40 240");
  await bot.press("full:yes");
  await bot.press("fuel");
  await bot.press("confirm");
  await bot.send("/abast 1500 50 300");
  await bot.press("full:yes");
  expect(bot.last().text).toContain("Combustível: aditivada");
  await bot.press("confirm");
  await bot.send("/consumo");
  expect(bot.last().text).toContain("10,0 km/l");
  await bot.send("/km 900");
  expect(bot.last().text).toContain("menor que o último informado (1.500)");
  await bot.send("/vencimento ipva 15/01 1850");
  await bot.press("confirm");
  await bot.send("/vencimentos");
  expect(bot.last().text).toContain("IPVA — 15/01/2027");
});
