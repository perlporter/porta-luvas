import { env } from "cloudflare:workers";
import { createApp } from "../src/app.ts";
import { latest } from "./flows/run.ts";

type Sent = { text: string; buttons: string[] };
type Options = { secret?: string | null; from?: number; chatType?: "private" | "group"; updateId?: number };

let nextUpdateId = 1000;

/** Sobe o app com a API do Telegram substituída por um transformer que só registra as chamadas. */
export function createHarness(
  now: () => Date = () => new Date("2026-12-23T15:00:00Z"),
  bindings: typeof env = env,
) {
  const sent: Sent[] = [];
  const documents: string[] = [];
  const shown: string[] = [];
  const failing: string[] = [];
  const app = createApp({
    now,
    transformer: async (_prev, method, payload) => {
      const failure = failing.indexOf(method);
      if (failure >= 0) {
        failing.splice(failure, 1);
        return { ok: false, error_code: 400, description: "falha simulada" } as never;
      }
      if (method === "getMe") {
        return { ok: true, result: { id: 1000, is_bot: true, first_name: "t", username: "t_bot" } as never };
      }
      if (method === "sendDocument") {
        documents.push((payload as { document: { filename: string } }).document.filename);
      }
      if (method === "sendMessage") {
        const p = payload as {
          text: string;
          reply_markup?: { inline_keyboard: { callback_data: string }[][] };
        };
        shown.push(...(p.reply_markup?.inline_keyboard.flat().map((b) => b.callback_data) ?? []));
        sent.push({
          text: p.text,
          buttons: p.reply_markup?.inline_keyboard.flat().map((b) => b.callback_data) ?? [],
        });
      }
      return { ok: true, result: true as never };
    },
  });

  const post = (update: object, secret: string | null = "test-secret") =>
    app.request(
      "/telegram",
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(secret === null ? {} : { "X-Telegram-Bot-Api-Secret-Token": secret }),
        },
        body: JSON.stringify(update),
      },
      bindings,
    );

  const parts = (o: Options) => ({
    from: { id: o.from ?? 42, is_bot: false, first_name: "u" },
    chat: { id: o.from ?? 42, type: o.chatType ?? "private" },
  });

  return {
    sent,
    documents,
    failNext: (method: string) => failing.push(method),
    last: () => sent.at(-1) as Sent,
    send(text: string, o: Options = {}) {
      const { from, chat } = parts(o);
      const entities = text.startsWith("/")
        ? [{ type: "bot_command", offset: 0, length: (text.split(" ")[0] as string).length }]
        : [];
      return post(
        {
          update_id: o.updateId ?? nextUpdateId++,
          message: { message_id: 1, date: 0, chat, from, text, entities },
        },
        o.secret === undefined ? "test-secret" : o.secret,
      );
    },
    press(data: string, o: Options = {}) {
      const { from, chat } = parts(o);
      return post({
        update_id: o.updateId ?? nextUpdateId++,
        callback_query: {
          id: "c",
          chat_instance: "i",
          from,
          data: latest(shown, data),
          message: { message_id: 1, date: 0, chat },
        },
      });
    },
  };
}
