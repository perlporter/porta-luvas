import type { IsoDate } from "../domain/types.ts";

export type FuelType = "regular" | "additive";

export type Input =
  | { kind: "command"; name: string; args: string }
  | { kind: "text"; text: string }
  | { kind: "button"; data: string };

export type Reply = { text: string; buttons?: { label: string; data: string }[][] };

/** Cada fluxo acrescenta os seus efeitos a esta união. */
export type Effect = never;

export type FlowResult<S> = { state: S | null; replies: Reply[]; effects?: Effect[] };

export type FlowContext = {
  today: IsoDate;
  lastKm: number | null;
  lastFuelType: FuelType;
  plans: { id: string; name: string }[];
};

export interface Flow<S> {
  start(args: string, ctx: FlowContext): FlowResult<S>;
  handle(state: S, input: Input, ctx: FlowContext): FlowResult<S>;
}

export type Session = { flow: string; state: unknown };
