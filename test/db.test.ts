import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { initializeDb } from "../src/infrastructure/database/connection.js";
import * as schema from "../src/infrastructure/database/schema.js";
import { eq, and } from "drizzle-orm";
import { unlinkSync } from "fs";
import { resolve } from "path";
import { tmpdir } from "os";
import { randomBytes } from "crypto";

function createTestDb() {
  const dbPath = resolve(tmpdir(), `yoyaku-test-${Date.now()}-${randomBytes(4).toString("hex")}.db`);
  const db = initializeDb(dbPath);
  return { db, dbPath };
}

describe("Database schema", () => {
  let db: ReturnType<typeof initializeDb>;
  let dbPath: string;

  beforeEach(() => {
    const result = createTestDb();
    db = result.db;
    dbPath = result.dbPath;
  });

  afterEach(() => {
    try {
      unlinkSync(dbPath);
    } catch {
      // ignore
    }
  });

  describe("projects", () => {
    it("should create and retrieve a project", () => {
      const project = db
        .insert(schema.projects)
        .values({ name: "テスト美容院", description: "テスト用" })
        .returning()
        .get();

      expect(project.id).toBe(1);
      expect(project.name).toBe("テスト美容院");
      expect(project.description).toBe("テスト用");
      expect(project.createdAt).toBeTruthy();
    });

    it("should list projects", () => {
      db.insert(schema.projects)
        .values({ name: "プロジェクト1" })
        .run();
      db.insert(schema.projects)
        .values({ name: "プロジェクト2" })
        .run();

      const projects = db.select().from(schema.projects).all();
      expect(projects).toHaveLength(2);
    });
  });

  describe("resources", () => {
    it("should create a resource with availability", () => {
      const project = db
        .insert(schema.projects)
        .values({ name: "テスト" })
        .returning()
        .get();

      const resource = db
        .insert(schema.resources)
        .values({
          projectId: project.id,
          name: "田中",
          type: "staff",
          availability: JSON.stringify({
            strategy: "simple",
            hours: { start: "09:00", end: "18:00" },
            days: [1, 2, 3, 4, 5],
          }),
        })
        .returning()
        .get();

      expect(resource.name).toBe("田中");
      expect(resource.type).toBe("staff");
      const availability = JSON.parse(resource.availability!);
      const hours = availability.hours;
      expect(hours.start).toBe("09:00");
      expect(hours.end).toBe("18:00");
    });
  });

  describe("resource_groups", () => {
    it("should create a group and assign resources", () => {
      const project = db
        .insert(schema.projects)
        .values({ name: "テスト" })
        .returning()
        .get();

      const group = db
        .insert(schema.resourceGroups)
        .values({
          projectId: project.id,
          name: "スタイリスト",
          description: "美容師グループ",
        })
        .returning()
        .get();

      const resource = db
        .insert(schema.resources)
        .values({
          projectId: project.id,
          groupId: group.id,
          name: "田中",
          type: "staff",
        })
        .returning()
        .get();

      expect(resource.groupId).toBe(group.id);
    });
  });

  describe("restrictions", () => {
    it("should create a CEL restriction", () => {
      const project = db
        .insert(schema.projects)
        .values({ name: "テスト" })
        .returning()
        .get();

      const restriction = db
        .insert(schema.restrictions)
        .values({
          projectId: project.id,
          name: "週末制限",
          expression: "reservation.dayOfWeek == 0 || reservation.dayOfWeek == 6",
          type: "deny",
          combineMode: "and",
          priority: 0,
        })
        .returning()
        .get();

      expect(restriction.expression).toBe(
        "reservation.dayOfWeek == 0 || reservation.dayOfWeek == 6",
      );
      expect(restriction.type).toBe("deny");
    });
  });

  describe("reservations", () => {
    it("should create a reservation", () => {
      const project = db
        .insert(schema.projects)
        .values({ name: "テスト" })
        .returning()
        .get();

      const reservation = db
        .insert(schema.reservations)
        .values({
          projectId: project.id,
          email: "user@example.com",
          startTime: "11:30",
          endTime: "12:30",
          date: "2026-02-09",
        })
        .returning()
        .get();

      expect(reservation.email).toBe("user@example.com");
      expect(reservation.startTime).toBe("11:30");
      expect(reservation.endTime).toBe("12:30");
      expect(reservation.date).toBe("2026-02-09");
      expect(reservation.status).toBe("confirmed");
    });

    it("should list reservations by project and date", () => {
      const project = db
        .insert(schema.projects)
        .values({ name: "テスト" })
        .returning()
        .get();

      db.insert(schema.reservations)
        .values({
          projectId: project.id,
          email: "a@test.com",
          startTime: "10:00",
          endTime: "11:00",
          date: "2026-02-09",
        })
        .run();
      db.insert(schema.reservations)
        .values({
          projectId: project.id,
          email: "b@test.com",
          startTime: "14:00",
          endTime: "15:00",
          date: "2026-02-09",
        })
        .run();
      db.insert(schema.reservations)
        .values({
          projectId: project.id,
          email: "c@test.com",
          startTime: "10:00",
          endTime: "11:00",
          date: "2026-02-10",
        })
        .run();

      const feb9 = db
        .select()
        .from(schema.reservations)
        .where(
          and(
            eq(schema.reservations.projectId, project.id),
            eq(schema.reservations.date, "2026-02-09"),
          ),
        )
        .all();
      expect(feb9).toHaveLength(2);
    });
  });
});
