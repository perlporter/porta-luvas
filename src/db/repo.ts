import { asc, desc, eq, isNull } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import type { Due, IsoDate, PlanStatus, RecentEntry } from "../domain/types.ts";
import type { Effect, FlowContext, FlowResult, Reply, Session } from "../flows/types.ts";
import * as s from "./schema.ts";

export const open = (db: D1Database) => drizzle(db, { schema: s });
type Db = ReturnType<typeof open>;
type Statement = Parameters<Db["batch"]>[0][number];

/** Km da data mais recente entre abastecimentos, visitas e leituras; no empate, o maior. */
async function latestKm(db: Db) {
  const tables = [s.fuelings, s.serviceVisits, s.odometerReadings];
  const rows = await Promise.all(
    tables.map((t) =>
      db.select({ date: t.date, km: t.km }).from(t).orderBy(desc(t.date), desc(t.km)).limit(1),
    ),
  );
  return rows.flat().sort((a, b) => b.date.localeCompare(a.date) || b.km - a.km)[0] ?? null;
}

export async function listFuelings(db: D1Database) {
  return open(db).select().from(s.fuelings).orderBy(asc(s.fuelings.date), asc(s.fuelings.km));
}

/** Última execução: o item de visita mais recente do plano; sem ele, a baseline. */
export async function listPlanStatus(d1: D1Database): Promise<PlanStatus[]> {
  const db = open(d1);
  const [plans, items] = await Promise.all([
    db.select().from(s.maintenancePlans),
    db
      .select({ planId: s.serviceItems.planId, date: s.serviceVisits.date, km: s.serviceVisits.km })
      .from(s.serviceItems)
      .innerJoin(s.serviceVisits, eq(s.serviceItems.visitId, s.serviceVisits.id))
      .orderBy(desc(s.serviceVisits.date), desc(s.serviceVisits.km)),
  ]);
  return plans
    .map((p) => {
      const visit = items.find((i) => i.planId === p.id);
      const baselineIsNewer =
        visit &&
        p.baselineDate &&
        p.baselineKm !== null &&
        (p.baselineDate.localeCompare(visit.date) || p.baselineKm - visit.km) > 0;
      const done = baselineIsNewer ? undefined : visit;
      return {
        id: p.id,
        name: p.name,
        intervalKm: p.intervalKm,
        intervalMonths: p.intervalMonths,
        lastDate: done?.date ?? p.baselineDate,
        lastKm: done?.km ?? p.baselineKm,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
}

export async function listOpenDues(db: D1Database): Promise<Due[]> {
  return open(db)
    .select({
      id: s.dueDates.id,
      kind: s.dueDates.kind,
      label: s.dueDates.label,
      dueDate: s.dueDates.dueDate,
      amountCents: s.dueDates.amountCents,
    })
    .from(s.dueDates)
    .where(isNull(s.dueDates.paidAt))
    .orderBy(asc(s.dueDates.dueDate));
}

export async function listRecent(d1: D1Database, limit: number): Promise<RecentEntry[]> {
  const db = open(d1);
  const [fuelings, visits, readings] = await Promise.all([
    db.select().from(s.fuelings).orderBy(desc(s.fuelings.createdAt)).limit(limit),
    db.select().from(s.serviceVisits).orderBy(desc(s.serviceVisits.createdAt)).limit(limit),
    db.select().from(s.odometerReadings).orderBy(desc(s.odometerReadings.createdAt)).limit(limit),
  ]);
  return [
    ...fuelings.map((r) => ({ ...r, entity: "fueling" as const })),
    ...visits.map((r) => ({ ...r, entity: "visit" as const })),
    ...readings.map((r) => ({ ...r, entity: "odometer" as const, totalCents: undefined })),
  ]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit)
    .map(({ entity, id, date, km, totalCents }) => ({ entity, id, date, km, totalCents }));
}

const ENTITY_TABLES = { fueling: s.fuelings, visit: s.serviceVisits, odometer: s.odometerReadings };

export async function loadContext(db: D1Database, today: IsoDate): Promise<FlowContext> {
  const [latest, fuelings, plans, dues, recent] = await Promise.all([
    latestKm(open(db)),
    listFuelings(db),
    listPlanStatus(db),
    listOpenDues(db),
    listRecent(db, 5),
  ]);
  return {
    today,
    lastKm: latest?.km ?? null,
    lastKmDate: latest?.date ?? null,
    lastFuelType: fuelings.at(-1)?.fuelType ?? "regular",
    fuelings,
    plans,
    dues,
    recent,
  };
}

export async function loadSession(db: D1Database, chatId: number): Promise<Session | null> {
  const [row] = await open(db).select().from(s.sessions).where(eq(s.sessions.chatId, chatId));
  return (row?.state as Session | undefined) ?? null;
}

/** O que ainda precisa ser entregue ao usuário. */
export type Outbox = { replies: Reply[]; export: boolean };

/** `undefined`: update novo. `null`: já respondido. Outbox: gravado, mas a resposta falhou. */
export async function findUpdate(db: D1Database, updateId: number): Promise<Outbox | null | undefined> {
  const [row] = await open(db)
    .select()
    .from(s.processedUpdates)
    .where(eq(s.processedUpdates.updateId, updateId));
  return row ? (row.outbox as Outbox | null) : undefined;
}

export async function markDelivered(db: D1Database, updateId: number): Promise<void> {
  await open(db)
    .update(s.processedUpdates)
    .set({ outbox: null })
    .where(eq(s.processedUpdates.updateId, updateId));
}

type Meta = { userId: number; now: string };

const VEHICLE = "default";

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
  const db = open(d1);
  const meta = { userId: args.userId, now: args.now.toISOString() };
  const { state, effects = [] } = args.result;
  const session = state
    ? db
        .insert(s.sessions)
        .values({ chatId: args.chatId, state, updatedAt: meta.now })
        .onConflictDoUpdate({ target: s.sessions.chatId, set: { state, updatedAt: meta.now } })
    : db.delete(s.sessions).where(eq(s.sessions.chatId, args.chatId));
  const outbox = { replies: args.result.replies, export: effects.some((e) => e.type === "export") };
  await db.batch([
    db.insert(s.processedUpdates).values({ updateId: args.updateId, outbox }),
    session,
    ...effects.flatMap((e) => statements(db, e, meta)),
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
