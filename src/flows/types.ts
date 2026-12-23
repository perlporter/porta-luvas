import type { FuelingPoint } from "../domain/fuel.ts";
import type { Cents, Due, DueKind, Entity, IsoDate, Ml, PlanStatus, RecentEntry } from "../domain/types.ts";

export type FuelType = "regular" | "additive";

export type Input =
  | { kind: "command"; name: string; args: string }
  | { kind: "text"; text: string }
  | { kind: "button"; data: string };

export type Reply = { text: string; buttons?: { label: string; data: string }[][] };

/** Cada fluxo acrescenta os seus efeitos a esta união. */
export type FuelingData = {
  km: number;
  volumeMl: Ml;
  totalCents: Cents;
  fullTank: boolean;
  date: IsoDate;
  fuelType: FuelType;
  station: string | null;
};

export type VisitItem = { description: string; planId: string | null; costCents: Cents | null };

export type VisitData = {
  date: IsoDate;
  km: number;
  shop: string;
  totalCents: Cents;
  items: VisitItem[];
};

export type PlanChanges = {
  name?: string;
  intervalKm?: number | null;
  intervalMonths?: number | null;
  baselineDate?: IsoDate;
  baselineKm?: number;
};

export type DueData = { kind: DueKind; label: string; dueDate: IsoDate; amountCents: Cents | null };

export type EntryChanges = Partial<FuelingData> & { shop?: string };

export type Effect =
  | { type: "export" }
  | { type: "updateEntry"; entity: Entity; id: string; changes: EntryChanges }
  | { type: "deleteEntry"; entity: Entity; id: string }
  | { type: "saveDue"; data: DueData }
  | { type: "payDue"; id: string; paidAt: IsoDate }
  | { type: "deleteDue"; id: string }
  | { type: "saveVisit"; data: VisitData }
  | { type: "savePlan"; id: string | null; data: PlanChanges }
  | { type: "deletePlan"; id: string }
  | { type: "saveFueling"; data: FuelingData }
  | { type: "saveOdometer"; data: { km: number; date: IsoDate } };

export type FlowResult<S> = { state: S | null; replies: Reply[]; effects?: Effect[] };

export type FlowContext = {
  today: IsoDate;
  lastKm: number | null;
  lastKmDate: IsoDate | null;
  lastFuelType: FuelType;
  fuelings: FuelingPoint[];
  plans: PlanStatus[];
  dues: Due[];
  recent: RecentEntry[];
};

export interface Flow<S> {
  start(args: string, ctx: FlowContext): FlowResult<S>;
  handle(state: S, input: Input, ctx: FlowContext): FlowResult<S>;
}

export type Session = { flow: string; state: unknown; nonce?: string };
