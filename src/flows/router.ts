import { HELP } from "./commands.ts";
import { consumptionFlow } from "./consumption.ts";
import { dueButton, dueFlow, dueListFlow } from "./due.ts";
import { editFlow } from "./edit.ts";
import { fuelingFlow } from "./fueling.ts";
import { odometerFlow } from "./odometer.ts";
import { plansFlow } from "./plans.ts";
import { serviceFlow } from "./service.ts";
import type { Flow, FlowContext, FlowResult, Input, Session } from "./types.ts";

type Entry = { commands: string[]; flow: Flow<unknown> };

const flows: Record<string, Entry> = {
  fueling: { commands: ["abast"], flow: fuelingFlow as Flow<unknown> },
  odometer: { commands: ["km"], flow: odometerFlow as Flow<unknown> },
  service: { commands: ["servico"], flow: serviceFlow as Flow<unknown> },
  plans: { commands: ["planos"], flow: plansFlow as Flow<unknown> },
  due: { commands: ["vencimento"], flow: dueFlow as Flow<unknown> },
  dueList: { commands: ["vencimentos"], flow: dueListFlow as Flow<unknown> },
  edit: { commands: ["ultimos"], flow: editFlow as Flow<unknown> },
  consumption: { commands: ["consumo"], flow: consumptionFlow as Flow<unknown> },
};

const reply = (text: string, state: Session | null = null): FlowResult<Session> => ({
  state,
  replies: [{ text }],
});

const wrap = (name: string, result: FlowResult<unknown>): FlowResult<Session> => ({
  ...result,
  state: result.state === null ? null : { flow: name, state: result.state },
});

export function route(session: Session | null, input: Input, ctx: FlowContext): FlowResult<Session> {
  if (input.kind === "command") {
    if (input.name === "exportar") {
      return { state: null, replies: [{ text: "Gerando os arquivos…" }], effects: [{ type: "export" }] };
    }
    // um comando novo descarta a sessão em andamento
    if (input.name === "cancelar") return reply("Cancelado.");
    const found = Object.entries(flows).find(([, e]) => e.commands.includes(input.name));
    if (!found) return reply(HELP);
    const [name, entry] = found;
    return wrap(name, entry.flow.start(input.args, ctx));
  }
  if (input.kind === "button" && input.data === "cancel") return reply("Cancelado.");
  const global = dueButton(input, ctx);
  if (global) return { ...global, state: session };
  const entry = session ? flows[session.flow] : undefined;
  if (session && entry) return wrap(session.flow, entry.flow.handle(session.state, input, ctx));
  return reply(input.kind === "button" ? "Nada para confirmar." : HELP);
}
