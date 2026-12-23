import { asc, desc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import type { IsoDate } from "../domain/types.ts";
import type { Effect, FlowContext, FlowResult, Session } from "../flows/types.ts";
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

export async function loadContext(db: D1Database, today: IsoDate): Promise<FlowContext> {
  const [latest, fuelings] = await Promise.all([latestKm(open(db)), listFuelings(db)]);
  return {
    today,
    lastKm: latest?.km ?? null,
    lastKmDate: latest?.date ?? null,
    lastFuelType: fuelings.at(-1)?.fuelType ?? "regular",
    fuelings,
    plans: [],
    dues: [],
  };
}

export async function loadSession(db: D1Database, chatId: number): Promise<Session | null> {
  const [row] = await open(db).select().from(s.sessions).where(eq(s.sessions.chatId, chatId));
  return (row?.state as Session | undefined) ?? null;
}

export async function wasProcessed(db: D1Database, updateId: number): Promise<boolean> {
  const rows = await open(db)
    .select()
    .from(s.processedUpdates)
    .where(eq(s.processedUpdates.updateId, updateId));
  return rows.length > 0;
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
): Promise<void> {
  const db = open(d1);
  const meta = { userId: args.userId, now: args.now.toISOString() };
  const { state, effects = [] } = args.result;
  const session = state
    ? db
        .insert(s.sessions)
        .values({ chatId: args.chatId, state, updatedAt: meta.now })
        .onConflictDoUpdate({ target: s.sessions.chatId, set: { state, updatedAt: meta.now } })
    : db.delete(s.sessions).where(eq(s.sessions.chatId, args.chatId));
  await db.batch([
    db.insert(s.processedUpdates).values({ updateId: args.updateId }),
    session,
    ...effects.flatMap((e) => statements(db, e, meta)),
  ]);
}
