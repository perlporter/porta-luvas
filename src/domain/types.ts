export type IsoDate = string;
export type Cents = number;
export type Ml = number;

export type PlanStatus = {
  id: string;
  name: string;
  intervalKm: number | null;
  intervalMonths: number | null;
  lastDate: IsoDate | null;
  lastKm: number | null;
};

export type DueKind = "ipva" | "licensing" | "insurance" | "license" | "other";

export type Due = { id: string; kind: DueKind; label: string; dueDate: IsoDate; amountCents: Cents | null };

export type Entity = "fueling" | "visit" | "odometer";

export type RecentEntry = { entity: Entity; id: string; date: IsoDate; km: number; totalCents?: Cents };
