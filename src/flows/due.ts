import { formatDate, parseDate } from "../domain/date.ts";
import { parseMoney } from "../domain/parse.ts";
import type { Due, DueKind } from "../domain/types.ts";
import { ask, CONFIRM_ROW, done, money } from "./common.ts";
import type { Flow, FlowContext, FlowResult, Input } from "./types.ts";

type Draft = { kind?: DueKind; label?: string; dueDate?: string; amountCents?: number | null };
type State = { draft: Draft };

const LABELS: Record<DueKind, string> = {
  ipva: "IPVA",
  licensing: "Licenciamento",
  insurance: "Seguro",
  license: "CNH",
  other: "Outro",
};
const WORDS: Record<string, DueKind> = {
  ipva: "ipva",
  licenciamento: "licensing",
  seguro: "insurance",
  cnh: "license",
};
const USAGE = "Use: /vencimento <tipo> <data> [valor]\nEx.: /vencimento ipva 15/01/2027 1850,00";

function next(draft: Draft): FlowResult<State> {
  const state = { draft };
  if (!draft.kind) {
    return ask(
      state,
      "Que vencimento?",
      Object.entries(LABELS).map(([kind, label]) => [{ label, data: `kind:${kind}` }]),
    );
  }
  if (!draft.label) return ask(state, "Qual o nome?");
  if (!draft.dueDate) return ask(state, "Qual a data? (dd/mm ou dd/mm/aaaa)");
  if (draft.amountCents === undefined) {
    return ask(state, "Qual o valor?", [[{ label: "Pular", data: "skip" }]]);
  }
  const value = draft.amountCents === null ? "" : `\nValor: ${money(draft.amountCents)}`;
  return ask(state, `${draft.label}\nVence em: ${formatDate(draft.dueDate)}${value}`, [CONFIRM_ROW]);
}

export const dueFlow: Flow<State> = {
  start(args, ctx) {
    if (!args) return next({});
    const [word = "", when = "", value, ...rest] = args.replace(/r\$\s*/gi, "").split(/\s+/);
    const kind = WORDS[word.toLowerCase()] ?? "other";
    const dueDate = parseDate(when, ctx.today, "future");
    const amountCents = value === undefined ? null : parseMoney(value);
    if (!dueDate || rest.length || (value !== undefined && amountCents === null)) return done(USAGE);
    return next({ kind, label: kind === "other" ? word : LABELS[kind], dueDate, amountCents });
  },

  handle({ draft }, input, ctx) {
    if (input.kind === "button") {
      if (input.data.startsWith("kind:")) {
        const kind = input.data.slice(5) as DueKind;
        if (!(kind in LABELS)) return next(draft);
        return next({ ...draft, kind, label: kind === "other" ? undefined : LABELS[kind] });
      }
      if (input.data === "skip" && draft.dueDate) return next({ ...draft, amountCents: null });
      const { kind, label, dueDate, amountCents } = draft;
      if (input.data === "confirm" && kind && label && dueDate && amountCents !== undefined) {
        return done("Vencimento salvo. 📅", [
          { type: "saveDue", data: { kind, label, dueDate, amountCents } },
        ]);
      }
      return next(draft);
    }
    if (input.kind !== "text" || !draft.kind) return next(draft);
    if (!draft.label) return next({ ...draft, label: input.text.slice(0, 40) });
    if (!draft.dueDate) {
      const dueDate = parseDate(input.text, ctx.today, "future");
      return dueDate ? next({ ...draft, dueDate }) : ask({ draft }, "Data inválida. Envie dd/mm/aaaa.");
    }
    const amountCents = parseMoney(input.text);
    return amountCents === null
      ? ask({ draft }, "Não entendi. Qual o valor?")
      : next({ ...draft, amountCents });
  },
};

const describe = (d: Due) =>
  `• ${d.label} — ${formatDate(d.dueDate)}${d.amountCents === null ? "" : ` — ${money(d.amountCents)}`}`;

export const dueListFlow: Flow<never> = {
  start(_args, ctx) {
    if (!ctx.dues.length) return done("Nenhum vencimento em aberto.");
    return {
      state: null,
      replies: [
        {
          text: ["Vencimentos em aberto", ...ctx.dues.map(describe)].join("\n"),
          buttons: ctx.dues.map((d) => [
            { label: `Paguei ${d.label}`, data: `paid:${d.id}` },
            { label: "Apagar", data: `del:${d.id}` },
          ]),
        },
      ],
    };
  },
  handle: () => done(""),
};

/** Botões de lista e de aviso: funcionam sem sessão. */
export function dueButton(input: Input, ctx: FlowContext): FlowResult<never> | null {
  if (input.kind !== "button") return null;
  const [, action, id] = /^(paid|del|delyes):(.+)$/.exec(input.data) ?? [];
  if (!action || !id) return null;
  const due = ctx.dues.find((d) => d.id === id);
  if (!due) return done("Esse vencimento já não está em aberto.");
  if (action === "paid") {
    return done(`${due.label} marcado como pago. ✅`, [{ type: "payDue", id, paidAt: ctx.today }]);
  }
  if (action === "delyes") return done("Vencimento apagado.", [{ type: "deleteDue", id }]);
  return {
    state: null,
    replies: [
      {
        text: `Apagar ${describe(due).slice(2)}?`,
        buttons: [
          [
            { label: "Apagar", data: `delyes:${id}` },
            { label: "Cancelar", data: "dismiss" },
          ],
        ],
      },
    ],
  };
}
