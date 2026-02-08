import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { initializeDb, schema } from "../src/db/index.js";
import { getAvailableSlots } from "../src/lib/availability.js";
import { unlinkSync } from "fs";
import { resolve } from "path";
import { tmpdir } from "os";
import { randomBytes } from "crypto";

function createTestDb() {
  const dbPath = resolve(tmpdir(), `yoyaku-test-${Date.now()}-${randomBytes(4).toString("hex")}.db`);
  const db = initializeDb(dbPath);
  return { db, dbPath };
}

describe("Availability", () => {
  let db: ReturnType<typeof initializeDb>;
  let dbPath: string;
  let projectId: number;

  beforeEach(() => {
    const result = createTestDb();
    db = result.db;
    dbPath = result.dbPath;

    const project = db
      .insert(schema.projects)
      .values({ name: "テスト" })
      .returning()
      .get();
    projectId = project.id;
  });

  afterEach(() => {
    try {
      unlinkSync(dbPath);
    } catch {
      // ignore
    }
  });

  it("should return default slots (9:00-18:00) when no resources exist", () => {
    const slots = getAvailableSlots(db, projectId, "2026-02-09", 60, 30);

    // 9:00-10:00, 9:30-10:30, ..., 17:00-18:00
    expect(slots.length).toBeGreaterThan(0);
    expect(slots[0].start).toBe("09:00");
    expect(slots[0].end).toBe("10:00");
    expect(slots[slots.length - 1].start).toBe("17:00");
    expect(slots[slots.length - 1].end).toBe("18:00");
  });

  it("should exclude time slots with existing reservations", () => {
    db.insert(schema.reservations)
      .values({
        projectId,
        email: "test@test.com",
        startTime: "10:00",
        endTime: "11:00",
        date: "2026-02-09",
        status: "confirmed",
      })
      .run();

    const slots = getAvailableSlots(db, projectId, "2026-02-09", 60, 30);

    // 10:00-11:00 and overlapping slots should be excluded
    const conflictingSlots = slots.filter((s) => {
      const startMinutes =
        Number(s.start.split(":")[0]) * 60 + Number(s.start.split(":")[1]);
      const endMinutes =
        Number(s.end.split(":")[0]) * 60 + Number(s.end.split(":")[1]);
      return startMinutes < 11 * 60 && endMinutes > 10 * 60;
    });

    expect(conflictingSlots).toHaveLength(0);
  });

  it("should respect resource available hours", () => {
    db.insert(schema.resources)
      .values({
        projectId,
        name: "席A",
        type: "seat",
        availableHours: JSON.stringify({ start: "11:00", end: "14:00" }),
        availableDays: JSON.stringify([0, 1, 2, 3, 4, 5, 6]),
      })
      .run();

    const slots = getAvailableSlots(db, projectId, "2026-02-09", 60, 30);

    // All slots should be within 11:00-14:00
    for (const slot of slots) {
      const startMinutes =
        Number(slot.start.split(":")[0]) * 60 +
        Number(slot.start.split(":")[1]);
      const endMinutes =
        Number(slot.end.split(":")[0]) * 60 + Number(slot.end.split(":")[1]);
      expect(startMinutes).toBeGreaterThanOrEqual(11 * 60);
      expect(endMinutes).toBeLessThanOrEqual(14 * 60);
    }
  });

  it("should respect resource available days", () => {
    // Resource only available on weekdays (Mon-Fri = 1-5)
    db.insert(schema.resources)
      .values({
        projectId,
        name: "田中",
        type: "staff",
        availableHours: JSON.stringify({ start: "09:00", end: "18:00" }),
        availableDays: JSON.stringify([1, 2, 3, 4, 5]),
      })
      .run();

    // 2026-02-08 is Sunday (dayOfWeek=0)
    const sundaySlots = getAvailableSlots(
      db,
      projectId,
      "2026-02-08",
      60,
      30,
    );
    expect(sundaySlots).toHaveLength(0);

    // 2026-02-09 is Monday (dayOfWeek=1)
    const mondaySlots = getAvailableSlots(
      db,
      projectId,
      "2026-02-09",
      60,
      30,
    );
    expect(mondaySlots.length).toBeGreaterThan(0);
  });

  it("should apply CEL deny restrictions", () => {
    // Deny reservations starting before 10:00
    db.insert(schema.restrictions)
      .values({
        projectId,
        name: "朝制限",
        expression: "reservation.startHour < 10",
        type: "deny",
        combineMode: "and",
        priority: 0,
      })
      .run();

    const slots = getAvailableSlots(db, projectId, "2026-02-09", 60, 30);

    // No slots should start before 10:00
    for (const slot of slots) {
      const startHour = Number(slot.start.split(":")[0]);
      expect(startHour).toBeGreaterThanOrEqual(10);
    }
  });
});
