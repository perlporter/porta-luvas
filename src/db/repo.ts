import { asc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import type { FuelingPoint } from "../domain/fuel.ts";
import type { Due, IsoDate, PlanStatus, RecentEntry } from "../domain/types.ts";
import type { Effect, FlowContext, FlowResult, FuelType, Reply, Session } from "../flows/types.ts";
import * as s from "./schema.ts";

export const open = (db: D1Database) => drizzle(db);
type Db = ReturnType<typeof open>;
type Statement = Parameters<Db["batch"]>[0][number];

/** Leituras em SQL direto: cada ida ao D1 e cada consulta montada custam CPU, e há só 10 ms. */
const SQL = {
  km: `SELECT date, km FROM (
    SELECT date, km FROM fuelings UNION ALL
    SELECT date, km FROM service_visits UNION ALL
    SELECT date, km FROM odometer_readings
  ) ORDER BY date DESC, km DESC LIMIT 1`,
  fuel: "SELECT fuel_type AS fuelType FROM fuelings ORDER BY date DESC, km DESC LIMIT 1",
  fuelings: `SELECT id, km, volume_ml AS volumeMl, total_cents AS totalCents, full_tank AS fullTank
    FROM fuelings`,
  plans: `SELECT id, name, interval_km AS intervalKm, interval_months AS intervalMonths,
    baseline_date AS baselineDate, baseline_km AS baselineKm FROM maintenance_plans`,
  planVisits: `SELECT i.plan_id AS planId, v.date, v.km FROM service_items i
    JOIN service_visits v ON v.id = i.visit_id
    WHERE i.plan_id IS NOT NULL ORDER BY v.date DESC, v.km DESC`,
  dues: `SELECT id, kind, label, due_date AS dueDate, amount_cents AS amountCents
    FROM due_dates WHERE paid_at IS NULL ORDER BY due_date`,
  recent: `SELECT * FROM (
    SELECT 'fueling' AS entity, id, date, km, total_cents AS totalCents, created_at FROM fuelings UNION ALL
    SELECT 'visit', id, date, km, total_cents, created_at FROM service_visits UNION ALL
    SELECT 'odometer', id, date, km, NULL, created_at FROM odometer_readings
  ) ORDER BY created_at DESC LIMIT ?`,
};

export type Need = "km" | "fuel" | "fuelings" | "plans" | "dues" | "recent";
const ALL: Need[] = ["km", "fuel", "fuelings", "plans", "dues", "recent"];
const RECENT = 5;

type Query = keyof typeof SQL;
type PlanRow = Omit<PlanStatus, "lastDate" | "lastKm"> & {
  baselineDate: IsoDate | null;
  baselineKm: number | null;
};
type VisitRow = { planId: string; date: IsoDate; km: number };
type RecentRow = Omit<RecentEntry, "totalCents"> & { totalCents: number | null };

async function read(db: D1Database, queries: Query[]) {
  const statements = queries.map((q) => {
    const statement = db.prepare(SQL[q]);
    return q === "recent" ? statement.bind(RECENT) : statement;
  });
  const results = statements.length ? await db.batch(statements) : [];
  return <T>(query: Query) => (results[queries.indexOf(query)]?.results ?? []) as T[];
}

/** Última execução: a visita mais recente do plano ou a baseline, a que for mais nova. */
function toPlanStatus(plans: PlanRow[], visits: VisitRow[]): PlanStatus[] {
  return plans
    .map(({ baselineDate, baselineKm, ...plan }) => {
      const visit = visits.find((v) => v.planId === plan.id);
      const baselineIsNewer =
        visit &&
        baselineDate &&
        baselineKm !== null &&
        (baselineDate.localeCompare(visit.date) || baselineKm - visit.km) > 0;
      const done = baselineIsNewer ? undefined : visit;
      return { ...plan, lastDate: done?.date ?? baselineDate, lastKm: done?.km ?? baselineKm };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
}

const toRecent = (rows: RecentRow[]): RecentEntry[] =>
  rows.map(({ entity, id, date, km, totalCents }) => ({
    entity,
    id,
    date,
    km,
    totalCents: totalCents ?? undefined,
  }));

export async function listPlanStatus(db: D1Database): Promise<PlanStatus[]> {
  const rows = await read(db, ["plans", "planVisits"]);
  return toPlanStatus(rows("plans"), rows("planVisits"));
}

export async function listOpenDues(db: D1Database): Promise<Due[]> {
  return (await read(db, ["dues"]))<Due>("dues");
}

export async function listRecent(db: D1Database): Promise<RecentEntry[]> {
  return toRecent((await read(db, ["recent"]))<RecentRow>("recent"));
}

/** Carrega, em uma única ida ao banco, só o que foi pedido. */
export async function loadContext(db: D1Database, today: IsoDate, needs = ALL): Promise<FlowContext> {
  const queries: Query[] = needs.flatMap((n): Query[] => (n === "plans" ? ["plans", "planVisits"] : [n]));
  const rows = await read(db, queries);
  const [latest] = rows<{ date: IsoDate; km: number }>("km");
  const [fuel] = rows<{ fuelType: FuelType }>("fuel");
  return {
    today,
    lastKm: latest?.km ?? null,
    lastKmDate: latest?.date ?? null,
    lastFuelType: fuel?.fuelType ?? "regular",
    fuelings: rows<FuelingPoint & { fullTank: number | boolean }>("fuelings").map((f) => ({
      ...f,
      fullTank: Boolean(f.fullTank),
    })),
    plans: toPlanStatus(rows("plans"), rows("planVisits")),
    dues: rows<Due>("dues"),
    recent: toRecent(rows<RecentRow>("recent")),
  };
}

export async function listFuelings(db: D1Database) {
  return open(db).select().from(s.fuelings).orderBy(asc(s.fuelings.date), asc(s.fuelings.km));
}

/** O que ainda precisa ser entregue ao usuário. */
export type Outbox = { replies: Reply[]; export: boolean };

/**
 * Estado da mensagem. `pending` indefinido: update novo; `null`: já respondido;
 * Outbox: gravado, mas a resposta falhou.
 */
export async function loadState(db: D1Database, updateId: number, chatId: number) {
  const [update, session] = await db.batch<{ outbox?: string | null; state?: string }>([
    db.prepare("SELECT outbox FROM processed_updates WHERE update_id = ?").bind(updateId),
    db.prepare("SELECT state FROM sessions WHERE chat_id = ?").bind(chatId),
  ]);
  const row = update?.results[0];
  const state = session?.results[0]?.state;
  return {
    pending: row ? (JSON.parse(row.outbox ?? "null") as Outbox | null) : undefined,
    session: state ? (JSON.parse(state) as Session) : null,
  };
}

export async function markDelivered(db: D1Database, updateId: number): Promise<void> {
  await db.prepare("UPDATE processed_updates SET outbox = NULL WHERE update_id = ?").bind(updateId).run();
}

type Meta = { userId: number; now: string };

const VEHICLE = "default";
const ENTITY_TABLES = { fueling: s.fuelings, visit: s.serviceVisits, odometer: s.odometerReadings };

function statements(db: Db, effect: Effect, meta: Meta): Statement[] {
  const base = () => ({
    id: crypto.randomUUID(),
    vehicleId: VEHICLE,
    createdBy: meta.userId,
    createdAt: meta.now,
  });
  switch (effect.type) {
    case "updateEntry": {
      const table = ENTITY_TABLES[effect.entity];
      return [db.update(table).set(effect.changes).where(eq(table.id, effect.id))];
    }
    case "deleteEntry": {
      const table = ENTITY_TABLES[effect.entity];
      return [db.delete(table).where(eq(table.id, effect.id))];
    }
    case "export":
      return []; // não grava nada: o bot envia os arquivos
    case "saveDue":
      return [
        db.insert(s.dueDates).values({
          ...effect.data,
          id: crypto.randomUUID(),
          vehicleId: VEHICLE,
          createdBy: meta.userId,
        }),
      ];
    case "payDue":
      return [db.update(s.dueDates).set({ paidAt: effect.paidAt }).where(eq(s.dueDates.id, effect.id))];
    case "deleteDue":
      return [db.delete(s.dueDates).where(eq(s.dueDates.id, effect.id))];
    case "saveVisit": {
      const { items, ...visit } = effect.data;
      const row = { ...base(), ...visit };
      return [
        db.insert(s.serviceVisits).values(row),
        ...items.map((i) =>
          db.insert(s.serviceItems).values({ id: crypto.randomUUID(), visitId: row.id, ...i }),
        ),
      ];
    }
    case "savePlan":
      return effect.id
        ? [db.update(s.maintenancePlans).set(effect.data).where(eq(s.maintenancePlans.id, effect.id))]
        : [
            db.insert(s.maintenancePlans).values({
              ...effect.data,
              id: crypto.randomUUID(),
              vehicleId: VEHICLE,
              name: effect.data.name ?? "Plano",
            }),
          ];
    case "deletePlan":
      return [db.delete(s.maintenancePlans).where(eq(s.maintenancePlans.id, effect.id))];
    case "saveFueling":
      return [db.insert(s.fuelings).values({ ...base(), ...effect.data })];
    case "saveOdometer":
      return [db.insert(s.odometerReadings).values({ ...base(), ...effect.data })];
  }
}

/** Grava efeitos, sessão e update_id em um único batch: ou tudo, ou nada. */
export async function applyResult(
  d1: D1Database,
  args: { updateId: number; chatId: number; userId: number; now: Date; result: FlowResult<Session> },
): Promise<Outbox> {
  const meta = { userId: args.userId, now: args.now.toISOString() };
  const { state, effects = [] } = args.result;
  const outbox = { replies: args.result.replies, export: effects.some((e) => e.type === "export") };
  const session = state
    ? d1
        .prepare(
          `INSERT INTO sessions (chat_id, state, updated_at) VALUES (?1, ?2, ?3)
           ON CONFLICT (chat_id) DO UPDATE SET state = ?2, updated_at = ?3`,
        )
        .bind(args.chatId, JSON.stringify(state), meta.now)
    : d1.prepare("DELETE FROM sessions WHERE chat_id = ?").bind(args.chatId);
  let writes: D1PreparedStatement[] = [];
  if (effects.length) {
    const db = open(d1);
    writes = effects
      .flatMap((e) => statements(db, e, meta))
      .map((statement) => {
        const { sql, params } = (
          statement as unknown as { toSQL(): { sql: string; params: unknown[] } }
        ).toSQL();
        return d1.prepare(sql).bind(...params);
      });
  }
  await d1.batch([
    d1
      .prepare("INSERT INTO processed_updates (update_id, outbox) VALUES (?, ?)")
      .bind(args.updateId, JSON.stringify(outbox)),
    session,
    ...writes,
  ]);
  return outbox;
}

export async function listNotifications(db: D1Database): Promise<Map<string, IsoDate>> {
  const rows = await open(db).select().from(s.notifications);
  return new Map(rows.map((r) => [r.key, r.lastSentDate]));
}

export async function markNotified(d1: D1Database, keys: string[], date: IsoDate): Promise<void> {
  const db = open(d1);
  const statement = (key: string) =>
    db
      .insert(s.notifications)
      .values({ key, lastSentDate: date })
      .onConflictDoUpdate({ target: s.notifications.key, set: { lastSentDate: date } });
  const [first, ...rest] = keys;
  if (first) await db.batch([statement(first), ...rest.map(statement)]);
}

export async function exportData(d1: D1Database) {
  const db = open(d1);
  const [fuelings, services, readings, plans, dues] = await Promise.all([
    listFuelings(d1),
    db
      .select({
        date: s.serviceVisits.date,
        km: s.serviceVisits.km,
        shop: s.serviceVisits.shop,
        totalCents: s.serviceVisits.totalCents,
        description: s.serviceItems.description,
        costCents: s.serviceItems.costCents,
      })
      .from(s.serviceVisits)
      .innerJoin(s.serviceItems, eq(s.serviceItems.visitId, s.serviceVisits.id))
      .orderBy(asc(s.serviceVisits.date)),
    db.select().from(s.odometerReadings).orderBy(asc(s.odometerReadings.date)),
    listPlanStatus(d1),
    db.select().from(s.dueDates).orderBy(asc(s.dueDates.dueDate)),
  ]);
  return { fuelings, services, readings, plans, dues };
}
