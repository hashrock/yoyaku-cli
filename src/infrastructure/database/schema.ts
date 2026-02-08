import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";

export const projects = sqliteTable("projects", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  description: text("description"),
  businessHours: text("business_hours"),
  createdAt: text("created_at")
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
});

export const resourceGroups = sqliteTable("resource_groups", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id")
    .notNull()
    .references(() => projects.id),
  name: text("name").notNull(),
  description: text("description"),
});

export const resources = sqliteTable("resources", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id")
    .notNull()
    .references(() => projects.id),
  groupId: integer("group_id").references(() => resourceGroups.id),
  name: text("name").notNull(),
  type: text("type").notNull(),
  availableHours: text("available_hours"),
  availableDays: text("available_days"),
  capacity: integer("capacity").notNull().default(1),
  createdAt: text("created_at")
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
});

export const restrictions = sqliteTable("restrictions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id")
    .notNull()
    .references(() => projects.id),
  name: text("name").notNull(),
  expression: text("expression").notNull(),
  type: text("type").notNull().default("deny"),
  combineMode: text("combine_mode").notNull().default("and"),
  priority: integer("priority").notNull().default(0),
  validFrom: text("valid_from"),
  validUntil: text("valid_until"),
  recurrence: text("recurrence"),
  createdAt: text("created_at")
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
});

export const scheduleOverrides = sqliteTable("schedule_overrides", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  resourceId: integer("resource_id")
    .notNull()
    .references(() => resources.id),
  date: text("date").notNull(),
  available: integer("available", { mode: "boolean" }).notNull(),
  availableHours: text("available_hours"),
  createdAt: text("created_at")
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
});

export const reservations = sqliteTable("reservations", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id")
    .notNull()
    .references(() => projects.id),
  resourceId: integer("resource_id").references(() => resources.id),
  email: text("email").notNull(),
  startTime: text("start_time").notNull(),
  endTime: text("end_time").notNull(),
  date: text("date").notNull(),
  status: text("status").notNull().default("confirmed"),
  createdAt: text("created_at")
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
});
