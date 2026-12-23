import { formatDate, parseDate } from "../domain/date.ts";
import { parseKm } from "../domain/parse.ts";
import type { PlanStatus } from "../domain/types.ts";
import { ask, CONFIRM_ROW, done, number } from "./common.ts";
import type { Flow, FlowContext, FlowResult, PlanChanges } from "./types.ts";

type State = {
  step: "list" | "menu" | "name" | "interval" | "baseline" | "delete";
  id?: string;
  name?: string;
};

const INTERVAL_HELP = 'Envie "km meses", com - no que não se aplica. Ex.: 10000 12 ou - 24';

const interval = (p: PlanStatus) =>
  [p.intervalKm && `${number(p.intervalKm)} km`, p.intervalMonths && `${p.intervalMonths} meses`]
    .filter(Boolean)
    .join(" / ");

const last = (p: PlanStatus) =>
  p.lastDate && p.lastKm !== null ? `${formatDate(p.lastDate)}, ${number(p.lastKm)} km` : "sem registro";

function list(ctx: FlowContext): FlowResult<State> {
  return ask(
    { step: "list" },
    ["Planos de manutenção", ...ctx.plans.map((p) => `• ${p.name}: ${interval(p)} — ${last(p)}`)].join("\n"),
    [
      ...ctx.plans.map((p) => [{ label: p.name, data: `plan:${p.id}` }]),
      [{ label: "➕ Novo plano", data: "plan:new" }],
    ],
  );
}

function parseInterval(text: string): { intervalKm: number | null; intervalMonths: number | null } | null {
  const [km, months, ...rest] = text.trim().split(/\s+/);
  if (!km || !months || rest.length) return null;
  const intervalKm = km === "-" ? null : parseKm(km);
  const intervalMonths = months === "-" ? null : /^\d{1,3}$/.test(months) ? Number(months) : 0;
  if ((km !== "-" && !intervalKm) || intervalMonths === 0) return null;
  return { intervalKm, intervalMonths };
}

const save = (id: string | null, data: PlanChanges) =>
  done<State>("Plano salvo.", [{ type: "savePlan", id, data }]);

export const plansFlow: Flow<State> = {
  start: (_args, ctx) => list(ctx),

  handle(state, input, ctx) {
    if (input.kind === "button" && input.data.startsWith("plan:")) {
      const id = input.data.slice(5);
      if (id === "new") return ask({ step: "name" }, "Nome do novo plano?");
      const plan = ctx.plans.find((p) => p.id === id);
      if (!plan) return list(ctx);
      return ask({ step: "menu", id }, `${plan.name}: ${interval(plan)} — ${last(plan)}`, [
        [
          { label: "Intervalo", data: "interval" },
          { label: "Última execução", data: "baseline" },
        ],
        [{ label: "Apagar", data: "delete" }],
      ]);
    }
    if (state.step === "menu" && input.kind === "button") {
      if (input.data === "interval") return ask({ ...state, step: "interval" }, INTERVAL_HELP);
      if (input.data === "baseline") {
        return ask({ ...state, step: "baseline" }, 'Envie "km data". Ex.: 95000 10/06/2026');
      }
      if (input.data === "delete") {
        return ask({ ...state, step: "delete" }, "Apagar este plano?", [CONFIRM_ROW]);
      }
    }
    if (state.step === "delete" && input.kind === "button" && input.data === "confirm" && state.id) {
      const name = ctx.plans.find((p) => p.id === state.id)?.name ?? "Plano";
      return done(`Plano apagado: ${name}.`, [{ type: "deletePlan", id: state.id }]);
    }
    if (input.kind !== "text") return ask(state, "Use os botões ou /cancelar.");

    if (state.step === "name") {
      return ask({ step: "interval", name: input.text.slice(0, 40) }, INTERVAL_HELP);
    }
    if (state.step === "interval") {
      const data = parseInterval(input.text);
      if (!data) return ask(state, `Não entendi. ${INTERVAL_HELP}`);
      if (data.intervalKm === null && data.intervalMonths === null) {
        return ask(state, `Informe pelo menos um dos dois. ${INTERVAL_HELP}`);
      }
      return state.id ? save(state.id, data) : save(null, { name: state.name, ...data });
    }
    if (state.step === "baseline" && state.id) {
      const [km, when] = input.text.trim().split(/\s+/);
      const baselineKm = parseKm(km ?? "");
      const baselineDate = parseDate(when ?? "", ctx.today, "past");
      if (baselineKm === null || !baselineDate || baselineDate > ctx.today) {
        return ask(state, 'Não entendi. Envie "km data", ex.: 95000 10/06/2026');
      }
      return save(state.id, { baselineKm, baselineDate });
    }
    return ask(state, "Use os botões ou /cancelar.");
  },
};
