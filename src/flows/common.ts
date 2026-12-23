import type { FlowResult, Reply } from "./types.ts";

export const money = (cents: number) =>
  `R$ ${(cents / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const number = (value: number, digits = 0) =>
  value.toLocaleString("pt-BR", { minimumFractionDigits: digits, maximumFractionDigits: digits });

export const CONFIRM_ROW = [
  { label: "✅ Confirmar", data: "confirm" },
  { label: "✖️ Cancelar", data: "cancel" },
];

export const ask = <S>(state: S, text: string, buttons?: Reply["buttons"]): FlowResult<S> => ({
  state,
  replies: [{ text, buttons }],
});

export const done = <S>(text: string, effects: FlowResult<S>["effects"] = []): FlowResult<S> => ({
  state: null,
  replies: [{ text }],
  effects,
});
