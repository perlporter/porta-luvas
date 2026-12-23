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

/** Botões de lista valem a qualquer momento; os demais, só na mensagem mais recente. */
const LIST_BUTTON = /^(entry|plan|paid|del|delyes):|^dismiss$/;

/** Marca os botões com um código, para recusar toques em mensagens antigas. */
function wrap(name: string, result: FlowResult<unknown>, previous?: string): FlowResult<Session> {
  if (result.state === null) return { ...result, state: null };
  const stamped = result.replies.some((r) => r.buttons?.flat().some((b) => !LIST_BUTTON.test(b.data)));
  const nonce = !stamped && previous ? previous : crypto.randomUUID().slice(0, 6);
  const stamp = (b: { label: string; data: string }) =>
    LIST_BUTTON.test(b.data) ? b : { ...b, data: `${b.data}~${nonce}` };
  return {
    ...result,
    replies: result.replies.map((r) => ({ ...r, buttons: r.buttons?.map((row) => row.map(stamp)) })),
    state: { flow: name, state: result.state, nonce },
  };
}

function command(input: Input & { kind: "command" }, ctx: FlowContext): FlowResult<Session> {
  // um comando novo descarta a sessão em andamento
  if (input.name === "cancelar") return reply("Cancelado.");
  if (input.name === "exportar") return { ...reply("Gerando os arquivos…"), effects: [{ type: "export" }] };
  const found = Object.entries(flows).find(([, e]) => e.commands.includes(input.name));
  if (!found) return reply(HELP);
  const [name, entry] = found;
  return wrap(name, entry.flow.start(input.args, ctx));
}

function listButton(session: Session | null, input: Input & { kind: "button" }, ctx: FlowContext) {
  if (input.data === "dismiss") return reply("Ok, nada foi apagado.", session);
  const global = dueButton(input, ctx);
  if (global) return { ...global, state: session };
  const name = input.data.startsWith("entry:") ? "edit" : "plans";
  if (session && session.flow !== name) {
    return reply("Termine ou /cancelar o lançamento em andamento primeiro.", session);
  }
  const { flow } = flows[name] as Entry;
  return wrap(name, flow.handle(session?.state ?? { step: "list" }, input, ctx), session?.nonce);
}

export function route(session: Session | null, input: Input, ctx: FlowContext): FlowResult<Session> {
  if (input.kind === "command") return command(input, ctx);
  if (input.kind === "button" && LIST_BUTTON.test(input.data)) return listButton(session, input, ctx);

  const entry = session ? flows[session.flow] : undefined;
  if (!session || !entry) return reply(input.kind === "button" ? "Nada para confirmar." : HELP);
  if (input.kind === "text") {
    return wrap(session.flow, entry.flow.handle(session.state, input, ctx), session.nonce);
  }
  const [data = "", nonce] = input.data.split("~");
  if (nonce !== session.nonce) return reply("Esse botão é de uma mensagem antiga.", session);
  if (data === "cancel") return reply("Cancelado.");
  const result = entry.flow.handle(session.state, { kind: "button", data }, ctx);
  return wrap(session.flow, result, session.nonce);
}
