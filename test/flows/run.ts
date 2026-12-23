import { route } from "../../src/flows/router.ts";
import type { Effect, FlowContext, Input, Reply, Session } from "../../src/flows/types.ts";

export const ctx: FlowContext = {
  today: "2026-12-23",
  lastKm: 98000,
  lastKmDate: "2026-12-10",
  lastFuelType: "additive",
  fuelings: [],
  plans: [],
  dues: [],
  recent: [],
};

/** "/cmd args" vira comando, "[data]" vira botão, o resto é texto. */
export function run(steps: string[], context: Partial<FlowContext> = {}) {
  let session: Session | null = null;
  let replies: Reply[] = [];
  const effects: Effect[] = [];
  for (const step of steps) {
    const command = /^\/(\w+)\s*(.*)$/s.exec(step);
    const button = /^\[(.*)\]$/.exec(step);
    const input: Input = command
      ? { kind: "command", name: command[1] as string, args: command[2] as string }
      : button
        ? { kind: "button", data: button[1] as string }
        : { kind: "text", text: step };
    const result = route(session, input, { ...ctx, ...context });
    session = result.state;
    replies = result.replies;
    effects.push(...(result.effects ?? []));
  }
  const text = replies.map((r) => r.text).join("\n");
  const buttons = replies.flatMap((r) => r.buttons?.flat().map((b) => b.data) ?? []);
  return { session, effects, text, buttons };
}
