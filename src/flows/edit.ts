import { formatDate, parseDate } from "../domain/date.ts";
import { parseKm, parseMoney, parseVolume } from "../domain/parse.ts";
import type { Entity, RecentEntry } from "../domain/types.ts";
import { ask, CONFIRM_ROW, done, money, number } from "./common.ts";
import type { EntryChanges, Flow, FlowContext, FlowResult } from "./types.ts";

type Field = keyof EntryChanges;
type State = {
  id?: string;
  step: "list" | "menu" | "field" | "value" | "confirm" | "delete";
  field?: Field;
  changes?: EntryChanges;
};

const NAMES: Record<Entity, string> = { fueling: "Abastecimento", visit: "Oficina", odometer: "Km" };
const FIELDS: Record<Field, string> = {
  date: "Data",
  km: "Km",
  volumeMl: "Litros",
  totalCents: "Valor",
  fullTank: "Tanque cheio",
  fuelType: "Combustível",
  station: "Posto",
  shop: "Oficina",
};
const EDITABLE: Record<Entity, Field[]> = {
  fueling: ["date", "km", "volumeMl", "totalCents", "fullTank", "fuelType", "station"],
  visit: ["date", "km", "shop", "totalCents"],
  odometer: ["date", "km"],
};
/** Campos escolhidos por botão em vez de texto. */
const CHOICES: Partial<Record<Field, { label: string; value: EntryChanges }[]>> = {
  fullTank: [
    { label: "Sim", value: { fullTank: true } },
    { label: "Não", value: { fullTank: false } },
  ],
  fuelType: [
    { label: "Comum", value: { fuelType: "regular" } },
    { label: "Aditivada", value: { fuelType: "additive" } },
  ],
};

const describe = (e: RecentEntry) =>
  `${NAMES[e.entity]} ${formatDate(e.date)} · ${number(e.km)} km${e.totalCents === undefined ? "" : ` · ${money(e.totalCents)}`}`;

function parseField(field: Field, text: string, ctx: FlowContext): EntryChanges | null {
  if (field === "date") {
    const date = parseDate(text, ctx.today, "past");
    return date && date <= ctx.today ? { date } : null;
  }
  if (field === "km") {
    const km = parseKm(text);
    return km === null ? null : { km };
  }
  if (field === "volumeMl") {
    const volumeMl = parseVolume(text);
    return volumeMl === null ? null : { volumeMl };
  }
  if (field === "totalCents") {
    const totalCents = parseMoney(text);
    return totalCents === null ? null : { totalCents };
  }
  if (field === "shop") return { shop: text.slice(0, 60) };
  if (field === "station") return { station: text.slice(0, 60) };
  return null;
}

export const editFlow: Flow<State> = {
  start(_args, ctx) {
    if (!ctx.recent.length) return done("Nenhum lançamento ainda.");
    return ask(
      { step: "list" },
      "Últimos lançamentos. Toque em um para editar ou apagar.",
      ctx.recent.map((e) => [{ label: describe(e), data: `entry:${e.id}` }]),
    );
  },

  handle(state, input, ctx) {
    const picked =
      input.kind === "button" && input.data.startsWith("entry:") ? input.data.slice(6) : undefined;
    const entry = ctx.recent.find((e) => e.id === (picked ?? state.id));
    if (!entry) {
      return picked || state.id
        ? done("Esse lançamento já não existe.")
        : ask(state, "Toque em um lançamento ou /cancelar.");
    }
    const id = entry.id;
    if (picked) {
      return ask({ id, step: "menu" }, describe(entry), [
        [
          { label: "Editar", data: "edit" },
          { label: "Apagar", data: "delete" },
        ],
      ]);
    }
    const data = input.kind === "button" ? input.data : undefined;
    const summary = (changes: EntryChanges): FlowResult<State> =>
      ask({ id, step: "confirm", changes }, `${describe(entry)}\nNovo valor: ${show(changes)}`, [
        CONFIRM_ROW,
      ]);

    if (state.step === "menu" && data === "delete") {
      return ask({ id, step: "delete" }, `Apagar ${describe(entry)}?`, [CONFIRM_ROW]);
    }
    if (state.step === "delete" && data === "confirm") {
      return done(`Apagado: ${describe(entry)}`, [{ type: "deleteEntry", entity: entry.entity, id }]);
    }
    if (state.step === "menu" && data === "edit") {
      return ask(
        { id, step: "field" },
        "Qual campo?",
        EDITABLE[entry.entity].map((f) => [{ label: FIELDS[f], data: `field:${f}` }]),
      );
    }
    if (state.step === "field" && data?.startsWith("field:")) {
      const field = EDITABLE[entry.entity].find((f) => f === data.slice(6));
      if (!field) return ask(state, "Use os botões ou /cancelar.");
      const choices = CHOICES[field];
      return ask(
        { id, step: "value", field },
        `${FIELDS[field]}: qual o novo valor?`,
        choices && [choices.map((c, i) => ({ label: c.label, data: `choice:${i}` }))],
      );
    }
    if (state.step === "value" && state.field) {
      const changes =
        input.kind === "text"
          ? parseField(state.field, input.text, ctx)
          : data?.startsWith("choice:")
            ? (CHOICES[state.field]?.[Number(data.slice(7))]?.value ?? null)
            : null;
      return changes ? summary(changes) : ask(state, "Não entendi. Tente de novo ou /cancelar.");
    }
    if (state.step === "confirm" && data === "confirm" && state.changes) {
      return done("Lançamento atualizado.", [
        { type: "updateEntry", entity: entry.entity, id, changes: state.changes },
      ]);
    }
    return ask(state, "Use os botões ou /cancelar.");
  },
};

function show(c: EntryChanges): string {
  if (c.date) return formatDate(c.date);
  if (c.km !== undefined) return number(c.km);
  if (c.volumeMl !== undefined) return `${number(c.volumeMl / 1000, 2)} L`;
  if (c.totalCents !== undefined) return money(c.totalCents);
  if (c.fullTank !== undefined) return c.fullTank ? "tanque cheio" : "parcial";
  if (c.fuelType) return c.fuelType === "regular" ? "comum" : "aditivada";
  return c.station ?? c.shop ?? "";
}
