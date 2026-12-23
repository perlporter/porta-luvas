import { formatDate, parseDate } from "../domain/date.ts";
import { parseKm, parseMoney, parseVolume } from "../domain/parse.ts";
import { ask, CONFIRM_ROW, done, money, number } from "./common.ts";
import type { Flow, FlowContext, FlowResult, FuelingData, Input } from "./types.ts";

type Draft = Partial<FuelingData> & Pick<FuelingData, "date" | "fuelType" | "station">;
type State = { draft: Draft; editing?: "date" | "station" };

const USAGE = "Use: /abast <km> <litros> <valor> [data]\nEx.: /abast 98500 45,2 289,90";
const FUEL_LABEL = { regular: "comum", additive: "aditivada" };

const blank = (ctx: FlowContext): Draft => ({ date: ctx.today, fuelType: ctx.lastFuelType, station: null });

const complete = (d: Draft): d is FuelingData =>
  d.km !== undefined && d.volumeMl !== undefined && d.totalCents !== undefined && d.fullTank !== undefined;

/** Pergunta o próximo campo que falta ou mostra o resumo. */
function next(draft: Draft, ctx: FlowContext): FlowResult<State> {
  const state = { draft };
  if (draft.km === undefined) return ask(state, "Qual o km atual?");
  if (draft.volumeMl === undefined) return ask(state, "Quantos litros?");
  if (draft.totalCents === undefined) return ask(state, "Qual o valor total?");
  if (draft.fullTank === undefined) {
    return ask(state, "Completou o tanque?", [
      [
        { label: "Sim", data: "full:yes" },
        { label: "Não", data: "full:no" },
      ],
    ]);
  }
  const lines = [
    "Abastecimento",
    `Data: ${formatDate(draft.date)}`,
    `Km: ${number(draft.km)}`,
    `Litros: ${number(draft.volumeMl / 1000, 2)}`,
    `Valor: ${money(draft.totalCents)}`,
    `Tanque cheio: ${draft.fullTank ? "sim" : "não"}`,
    `Combustível: ${FUEL_LABEL[draft.fuelType]}`,
    ...(draft.station ? [`Posto: ${draft.station}`] : []),
  ];
  if (ctx.lastKm !== null && draft.km < ctx.lastKm) {
    lines.push(`⚠️ Km menor que o último informado (${number(ctx.lastKm)}).`);
  }
  return ask(state, lines.join("\n"), [
    CONFIRM_ROW,
    [
      { label: "Mudar data", data: "date" },
      { label: "Combustível", data: "fuel" },
      { label: "Posto", data: "station" },
    ],
  ]);
}

const pastDate = (text: string, ctx: FlowContext) => {
  const date = parseDate(text, ctx.today, "past");
  return date && date <= ctx.today ? date : null;
};

export const fuelingFlow: Flow<State> = {
  start(args, ctx) {
    if (!args) return next(blank(ctx), ctx);
    const parts = args.replace(/r\$\s*/gi, "").split(/\s+/);
    const [km, liters, total, when] = parts;
    const draft: Draft = {
      ...blank(ctx),
      km: parseKm(km ?? "") ?? undefined,
      volumeMl: parseVolume(liters ?? "") ?? undefined,
      totalCents: parseMoney(total ?? "") || undefined,
    };
    const date = when ? pastDate(when, ctx) : ctx.today;
    if (parts.length > 4 || !date || !draft.km || !draft.volumeMl || !draft.totalCents) return done(USAGE);
    return next({ ...draft, date }, ctx);
  },

  handle(state, input: Input, ctx) {
    const { draft, editing } = state;
    if (input.kind === "text") {
      if (editing === "date") {
        const date = pastDate(input.text, ctx);
        if (!date) return ask(state, "Data inválida. Envie dd/mm, hoje ou ontem.");
        return next({ ...draft, date }, ctx);
      }
      if (editing === "station") return next({ ...draft, station: input.text.slice(0, 60) }, ctx);
      if (draft.km === undefined) {
        const km = parseKm(input.text);
        return km === null ? ask(state, "Não entendi. Qual o km atual?") : next({ ...draft, km }, ctx);
      }
      if (draft.volumeMl === undefined) {
        const volumeMl = parseVolume(input.text);
        return volumeMl === null
          ? ask(state, "Não entendi. Quantos litros? Ex.: 45,2")
          : next({ ...draft, volumeMl }, ctx);
      }
      if (draft.totalCents === undefined) {
        const totalCents = parseMoney(input.text);
        return totalCents
          ? next({ ...draft, totalCents }, ctx)
          : ask(state, "Não entendi. Qual o valor total? Ex.: 289,90");
      }
      return next(draft, ctx);
    }
    if (input.kind !== "button") return next(draft, ctx);
    if (input.data === "full:yes" || input.data === "full:no") {
      return next({ ...draft, fullTank: input.data === "full:yes" }, ctx);
    }
    if (input.data === "date") return ask({ draft, editing: "date" }, "Qual a data? (dd/mm, hoje ou ontem)");
    if (input.data === "station") return ask({ draft, editing: "station" }, "Qual o posto?");
    if (input.data === "fuel") {
      return next({ ...draft, fuelType: draft.fuelType === "regular" ? "additive" : "regular" }, ctx);
    }
    if (input.data === "confirm" && complete(draft)) {
      return done("Abastecimento salvo. ⛽", [{ type: "saveFueling", data: draft }]);
    }
    return next(draft, ctx);
  },
};
