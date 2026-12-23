import { env } from "cloudflare:workers";
import type { Transformer } from "grammy";
import { beforeEach, expect, it } from "vitest";
import { runDaily } from "../../src/jobs/daily.ts";

const now = new Date("2026-12-23T12:00:00Z");
const calls: { method: string; payload: Record<string, unknown> }[] = [];
const api =
  (ok: boolean): Transformer =>
  async (_prev, method, payload) => {
    calls.push({ method, payload: payload as Record<string, unknown> });
    return (ok ? { ok, result: true } : { ok, error_code: 500, description: "falha" }) as never;
  };
const count = () => env.DB.prepare("SELECT COUNT(*) AS n FROM notifications").first("n");

beforeEach(async () => {
  calls.length = 0;
  await env.DB.batch([
    env.DB.prepare("DELETE FROM notifications"),
    env.DB.prepare("DELETE FROM due_dates"),
    env.DB.prepare(
      "INSERT INTO due_dates (id, vehicle_id, kind, label, due_date, created_by) VALUES ('d1','default','ipva','IPVA','2026-12-28',42)",
    ),
  ]);
});

it("envia uma única mensagem com Paguei e não repete no mesmo estágio", async () => {
  await runDaily(env, now, { transformer: api(true) });
  await runDaily(env, now, { transformer: api(true) });
  expect(calls).toHaveLength(1);
  expect(calls[0]?.payload.chat_id).toBe("42");
  expect(JSON.stringify(calls[0]?.payload.reply_markup)).toContain("paid:d1");
  expect(await count()).toBe(1);
});

it("falha no envio não marca como avisado", async () => {
  await expect(runDaily(env, now, { transformer: api(false) })).rejects.toThrow();
  expect(await count()).toBe(0);
});
