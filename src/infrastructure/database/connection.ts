import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema.js";
import { sql } from "drizzle-orm";
import { resolve } from "path";
import { homedir } from "os";
import { mkdirSync } from "fs";

const DATA_DIR = resolve(homedir(), ".yoyaku");

function ensureDataDir(): void {
  mkdirSync(DATA_DIR, { recursive: true });
}

export function getDbPath(): string {
  ensureDataDir();
  return resolve(DATA_DIR, "yoyaku.db");
}

export function createDb(dbPath?: string) {
  const path = dbPath ?? getDbPath();
  const sqlite = new Database(path);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  const db = drizzle(sqlite, { schema });
  return db;
}

export function initializeDb(dbPath?: string) {
  const path = dbPath ?? getDbPath();
  const sqlite = new Database(path);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");

  const db = drizzle(sqlite, { schema });

  db.run(sql`
    CREATE TABLE IF NOT EXISTS projects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT,
      business_hours TEXT,
      created_at TEXT NOT NULL
    )
  `);

  try {
    db.run(sql`ALTER TABLE projects ADD COLUMN business_hours TEXT`);
  } catch {
    // カラムが既に存在する場合は無視
  }

  db.run(sql`
    CREATE TABLE IF NOT EXISTS resource_groups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL REFERENCES projects(id),
      name TEXT NOT NULL,
      description TEXT
    )
  `);

  db.run(sql`
    CREATE TABLE IF NOT EXISTS resources (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL REFERENCES projects(id),
      group_id INTEGER REFERENCES resource_groups(id),
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      availability TEXT,
      capacity INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    )
  `);

  try {
    db.run(sql`ALTER TABLE resources ADD COLUMN capacity INTEGER NOT NULL DEFAULT 1`);
  } catch {
    // カラムが既に存在する場合は無視
  }

  // available_hours + available_days → availability への移行
  try {
    db.run(sql`ALTER TABLE resources ADD COLUMN availability TEXT`);
  } catch {
    // カラムが既に存在する場合は無視
  }

  db.run(sql`
    CREATE TABLE IF NOT EXISTS restrictions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL REFERENCES projects(id),
      name TEXT NOT NULL,
      expression TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'deny',
      combine_mode TEXT NOT NULL DEFAULT 'and',
      priority INTEGER NOT NULL DEFAULT 0,
      valid_from TEXT,
      valid_until TEXT,
      recurrence TEXT,
      created_at TEXT NOT NULL
    )
  `);

  db.run(sql`
    CREATE TABLE IF NOT EXISTS schedule_overrides (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      resource_id INTEGER NOT NULL REFERENCES resources(id),
      date TEXT NOT NULL,
      available INTEGER NOT NULL,
      available_hours TEXT,
      created_at TEXT NOT NULL
    )
  `);

  db.run(sql`
    CREATE TABLE IF NOT EXISTS reservations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL REFERENCES projects(id),
      resource_id INTEGER REFERENCES resources(id),
      email TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'confirmed',
      created_at TEXT NOT NULL
    )
  `);

  return db;
}

export { schema };
