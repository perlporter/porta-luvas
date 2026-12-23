import { parseKm } from "../domain/parse.ts";
import { ask, CONFIRM_ROW, done, number } from "./common.ts";
import type { Flow, FlowContext, FlowResult } from "./types.ts";

type State = { km?: number };

function summary(km: number, ctx: FlowContext): FlowResult<State> {
  const warning =
    ctx.lastKm !== null && km < ctx.lastKm
      ? `\n⚠️ Km menor que o último informado (${number(ctx.lastKm)}).`
      : "";
  return ask({ km }, `Km atual: ${number(km)}${warning}`, [CONFIRM_ROW]);
}

export const odometerFlow: Flow<State> = {
  start(args, ctx) {
    if (!args) return ask({}, "Qual o km atual?");
    const km = parseKm(args);
    return km === null ? done("Use: /km <valor>. Ex.: /km 98500") : summary(km, ctx);
  },
  handle(state, input, ctx) {
    if (input.kind === "button" && input.data === "confirm" && state.km !== undefined) {
      return done("Km registrado.", [{ type: "saveOdometer", data: { km: state.km, date: ctx.today } }]);
    }
    const km = input.kind === "text" ? parseKm(input.text) : (state.km ?? null);
    return km === null ? ask(state, "Não entendi. Qual o km atual?") : summary(km, ctx);
  },
};
