import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

const id = () => text("id").primaryKey();
const vehicleId = () =>
  text("vehicle_id")
    .notNull()
    .references(() => vehicles.id);

export const vehicles = sqliteTable("vehicles", { id: id(), name: text("name").notNull() });

export const fuelings = sqliteTable("fuelings", {
  id: id(),
  vehicleId: vehicleId(),
  date: text("date").notNull(),
  km: integer("km").notNull(),
  volumeMl: integer("volume_ml").notNull(),
  totalCents: integer("total_cents").notNull(),
  fullTank: integer("full_tank", { mode: "boolean" }).notNull(),
  fuelType: text("fuel_type", { enum: ["regular", "additive"] }).notNull(),
  station: text("station"),
  createdBy: integer("created_by").notNull(),
  createdAt: text("created_at").notNull(),
});

export const serviceVisits = sqliteTable("service_visits", {
  id: id(),
  vehicleId: vehicleId(),
  date: text("date").notNull(),
  km: integer("km").notNull(),
  shop: text("shop").notNull(),
  totalCents: integer("total_cents").notNull(),
  createdBy: integer("created_by").notNull(),
  createdAt: text("created_at").notNull(),
});

export const maintenancePlans = sqliteTable("maintenance_plans", {
  id: id(),
  vehicleId: vehicleId(),
  name: text("name").notNull(),
  intervalKm: integer("interval_km"),
  intervalMonths: integer("interval_months"),
  baselineDate: text("baseline_date"),
  baselineKm: integer("baseline_km"),
});

export const serviceItems = sqliteTable("service_items", {
  id: id(),
  visitId: text("visit_id")
    .notNull()
    .references(() => serviceVisits.id, { onDelete: "cascade" }),
  description: text("description").notNull(),
  planId: text("plan_id").references(() => maintenancePlans.id, { onDelete: "set null" }),
  costCents: integer("cost_cents"),
});

export const odometerReadings = sqliteTable("odometer_readings", {
  id: id(),
  vehicleId: vehicleId(),
  date: text("date").notNull(),
  km: integer("km").notNull(),
  createdBy: integer("created_by").notNull(),
  createdAt: text("created_at").notNull(),
});

export const dueDates = sqliteTable("due_dates", {
  id: id(),
  vehicleId: vehicleId(),
  kind: text("kind", { enum: ["ipva", "licensing", "insurance", "license", "other"] }).notNull(),
  label: text("label").notNull(),
  dueDate: text("due_date").notNull(),
  amountCents: integer("amount_cents"),
  paidAt: text("paid_at"),
  createdBy: integer("created_by").notNull(),
});

export const sessions = sqliteTable("sessions", {
  chatId: integer("chat_id").primaryKey(),
  state: text("state", { mode: "json" }).notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const processedUpdates = sqliteTable("processed_updates", {
  updateId: integer("update_id").primaryKey(),
  outbox: text("outbox", { mode: "json" }),
});

export const notifications = sqliteTable("notifications", {
  key: text("key").primaryKey(),
  lastSentDate: text("last_sent_date").notNull(),
});
