import { formatDate, parseDate } from "../domain/date.ts";
import { parseKm, parseMoney } from "../domain/parse.ts";
import type { PlanStatus } from "../domain/types.ts";
import { ask, CONFIRM_ROW, done, money, number } from "./common.ts";
import type { Flow, FlowContext, FlowResult, VisitData, VisitItem } from "./types.ts";

type Draft = Partial<VisitData> & { date: string; items: VisitItem[] };
type State = { draft: Draft; itemsDone?: boolean; editing?: "date" };

const USAGE =
  "Use: /servico <km> <valor> <oficina>; <item>, <item>\nValor por item é opcional: palheta=35,00";

const normalize = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase();

/** Liga o texto a um plano pelo nome ou por um começo de nome que só um plano tenha. */
function matchPlan(text: string, plans: PlanStatus[]): PlanStatus | undefined {
  const wanted = normalize(text);
  const exact = plans.find((p) => normalize(p.name) === wanted);
  if (exact) return exact;
  const starting = plans.filter((p) => normalize(p.name).startsWith(`${wanted} `));
  return starting.length === 1 ? starting[0] : undefined;
}

/** Separa por ; ou por vírgula que não seja a decimal de um valor. */
function parseItems(text: string, plans: PlanStatus[]): { items: VisitItem[]; invalid: string[] } {
  const invalid: string[] = [];
  const items = text
    .split(/;|,(?!\d)/)
    .map((raw) => {
      const [, name = raw, value] = /^(.*?)=\s*(.+)$/.exec(raw) ?? [];
      const plan = matchPlan(name, plans);
      const costCents = value ? parseMoney(value) : null;
      if (value && costCents === null) invalid.push(raw.trim());
      return {
        description: plan?.name ?? name.trim(),
        planId: plan?.id ?? null,
        costCents,
      };
    })
    .filter((item) => item.description !== "");
  return { items, invalid };
}

const merge = (items: VisitItem[], added: VisitItem[]) => [
  ...items.filter((i) => !added.some((a) => a.description === i.description)),
  ...added,
];

function itemsKeyboard(draft: Draft, ctx: FlowContext) {
  const chosen = new Set(draft.items.map((i) => i.planId));
  return [
    ...ctx.plans.map((p) => [{ label: `${chosen.has(p.id) ? "☑️ " : ""}${p.name}`, data: `item:${p.id}` }]),
    [{ label: "Pronto", data: "items:done" }],
  ];
}

function next(state: State, ctx: FlowContext): FlowResult<State> {
  const { draft } = state;
  if (draft.km === undefined) return ask(state, "Qual o km?");
  if (draft.shop === undefined) return ask(state, "Qual a oficina?");
  if (!state.itemsDone) {
    const chosen = draft.items.map((i) => `• ${i.description}`).join("\n");
    return ask(
      state,
      `Toque nos itens feitos ou escreva outros. Depois, "Pronto".${chosen ? `\n${chosen}` : ""}`,
      itemsKeyboard(draft, ctx),
    );
  }
  if (draft.totalCents === undefined) return ask(state, "Qual o valor total?");
  const lines = [
    "Visita à oficina",
    `Data: ${formatDate(draft.date)}`,
    `Km: ${number(draft.km)}`,
    `Oficina: ${draft.shop}`,
    `Valor: ${money(draft.totalCents)}`,
    ...draft.items.map((i) => {
      const reminder = i.planId ? " 🔔" : " (sem plano)";
      return `• ${i.description}${reminder}${i.costCents === null ? "" : ` — ${money(i.costCents)}`}`;
    }),
    "🔔 reinicia o lembrete do plano",
  ];
  if (ctx.lastKm !== null && draft.km < ctx.lastKm) {
    lines.push(`⚠️ Km menor que o último informado (${number(ctx.lastKm)}).`);
  }
  return ask(state, lines.join("\n"), [CONFIRM_ROW, [{ label: "Mudar data", data: "date" }]]);
}

export const serviceFlow: Flow<State> = {
  start(args, ctx) {
    const draft: Draft = { date: ctx.today, items: [] };
    if (!args) return next({ draft }, ctx);
    const m = /^(\S+)\s+(?:r\$\s*)?(\S+)\s+([^;]+);([\s\S]+)$/i.exec(args);
    const km = parseKm(m?.[1] ?? "");
    const totalCents = parseMoney(m?.[2] ?? "");
    const { items, invalid } = parseItems(m?.[4] ?? "", ctx.plans);
    if (invalid.length) return done(`Não entendi o valor em: ${invalid.join(", ")}\n${USAGE}`);
    if (!m || km === null || totalCents === null || items.length === 0) return done(USAGE);
    const shop = (m[3] as string).trim();
    return next({ draft: { ...draft, km, totalCents, shop, items }, itemsDone: true }, ctx);
  },

  handle(state, input, ctx) {
    const { draft } = state;
    const set = (patch: Partial<Draft>, extra: Partial<State> = {}) =>
      next({ ...state, editing: undefined, ...extra, draft: { ...draft, ...patch } }, ctx);

    if (input.kind === "text") {
      if (state.editing === "date") {
        const date = parseDate(input.text, ctx.today, "past");
        return date && date <= ctx.today ? set({ date }) : ask(state, "Data inválida. Envie dd/mm.");
      }
      if (draft.km === undefined) {
        const km = parseKm(input.text);
        return km === null ? ask(state, "Não entendi. Qual o km?") : set({ km });
      }
      if (draft.shop === undefined) return set({ shop: input.text.slice(0, 60) });
      if (!state.itemsDone) {
        const { items, invalid } = parseItems(input.text, ctx.plans);
        if (invalid.length)
          return ask(state, `Não entendi o valor em: ${invalid.join(", ")}. Ex.: palheta=35,00`);
        return set({ items: merge(draft.items, items) });
      }
      if (draft.totalCents === undefined) {
        const totalCents = parseMoney(input.text);
        return totalCents === null ? ask(state, "Não entendi. Qual o valor total?") : set({ totalCents });
      }
      return next(state, ctx);
    }
    if (input.kind !== "button") return next(state, ctx);
    if (input.data.startsWith("item:")) {
      const plan = ctx.plans.find((p) => p.id === input.data.slice(5));
      if (!plan) return next(state, ctx);
      const without = draft.items.filter((i) => i.planId !== plan.id);
      const item = { description: plan.name, planId: plan.id, costCents: null };
      return set({ items: without.length < draft.items.length ? without : [...without, item] });
    }
    if (input.data === "items:done") {
      return draft.items.length ? set({}, { itemsDone: true }) : ask(state, "Informe pelo menos um item.");
    }
    if (input.data === "date") return ask({ ...state, editing: "date" }, "Qual a data? (dd/mm)");
    const { km, shop, totalCents, date, items } = draft;
    if (input.data === "confirm" && state.itemsDone && km !== undefined && shop && totalCents !== undefined) {
      return done("Visita salva. 🔧", [{ type: "saveVisit", data: { date, km, shop, totalCents, items } }]);
    }
    return next(state, ctx);
  },
};
