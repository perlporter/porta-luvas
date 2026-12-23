import { desc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import type { IsoDate } from "../domain/types.ts";
import type { Effect, FlowContext, FlowResult, Session } from "../flows/types.ts";
import * as s from "./schema.ts";

export const open = (db: D1Database) => drizzle(db, { schema: s });
type Db = ReturnType<typeof open>;
type Statement = Parameters<Db["batch"]>[0][number];

export async function loadContext(db: D1Database, today: IsoDate): Promise<FlowContext> {
  const plans = await open(db)
    .select({ id: s.maintenancePlans.id, name: s.maintenancePlans.name })
    .from(s.maintenancePlans)
    .orderBy(desc(s.maintenancePlans.name));
  return { today, lastKm: null, lastFuelType: "regular", plans: plans.reverse() };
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

function statements(_db: Db, effect: Effect, _meta: Meta): Statement[] {
  return effect;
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
