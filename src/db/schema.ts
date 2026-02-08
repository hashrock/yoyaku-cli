import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";

/**
 * プロジェクト - 予約ページの単位
 */
export const projects = sqliteTable("projects", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  description: text("description"),
  /** 営業時間 (JSON: { start: "09:00", end: "20:00" }) */
  businessHours: text("business_hours"),
  createdAt: text("created_at")
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
});

/**
 * リソースグループ - リソースをグルーピングし、CELから参照可能にする
 */
export const resourceGroups = sqliteTable("resource_groups", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id")
    .notNull()
    .references(() => projects.id),
  name: text("name").notNull(),
  description: text("description"),
});

/**
 * リソース - 店の営業時間、従業員、席などを定義
 */
export const resources = sqliteTable("resources", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id")
    .notNull()
    .references(() => projects.id),
  groupId: integer("group_id").references(() => resourceGroups.id),
  name: text("name").notNull(),
  type: text("type").notNull(), // "staff" | "seat" | "room" etc.
  /** 営業時間・出勤時間の範囲定義 (JSON: { start, end } または [{ start, end }, ...] の配列) */
  availableHours: text("available_hours"),
  /** 出勤日・営業日の定義 (JSON: [0,1,2,3,4] = 月〜金) */
  availableDays: text("available_days"),
  /** 同時予約受付数 (デフォルト: 1) */
  capacity: integer("capacity").notNull().default(1),
  createdAt: text("created_at")
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
});

/**
 * 制約 (restrictions) - CEL式で予約の制約を定義
 * グループの組み合わせ(AND/OR/上書き)で制約を構成
 * 適用期間や繰り返し定義も持つ
 */
export const restrictions = sqliteTable("restrictions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id")
    .notNull()
    .references(() => projects.id),
  name: text("name").notNull(),
  /** CEL式 */
  expression: text("expression").notNull(),
  /** 制約の種類: "allow" | "deny" */
  type: text("type").notNull().default("deny"),
  /** 組み合わせ方法: "and" | "or" | "override" */
  combineMode: text("combine_mode").notNull().default("and"),
  /** 優先度 (override時に使用) */
  priority: integer("priority").notNull().default(0),
  /** 適用開始日 (ISO date) */
  validFrom: text("valid_from"),
  /** 適用終了日 (ISO date) */
  validUntil: text("valid_until"),
  /** 繰り返し定義 (JSON: { type: "weekly", days: [1,2,3,4,5] }) */
  recurrence: text("recurrence"),
  createdAt: text("created_at")
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
});

/**
 * スケジュールオーバーライド - 日付指定でリソースの出勤/休みを上書き
 */
export const scheduleOverrides = sqliteTable("schedule_overrides", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  resourceId: integer("resource_id")
    .notNull()
    .references(() => resources.id),
  /** 対象日 (YYYY-MM-DD) */
  date: text("date").notNull(),
  /** true=出勤, false=休み */
  available: integer("available", { mode: "boolean" }).notNull(),
  /** オーバーライド時の時間帯 (JSON: { start, end } または配列。nullならリソースのデフォルト時間) */
  availableHours: text("available_hours"),
  createdAt: text("created_at")
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
});

/**
 * 予約
 */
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
