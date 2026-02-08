import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { initializeDb, schema } from "../src/db/index.js";
import { getAvailableSlots } from "../src/lib/availability.js";
import { eq } from "drizzle-orm";
import { unlinkSync } from "fs";
import { resolve } from "path";
import { tmpdir } from "os";
import { randomBytes } from "crypto";

function createTestDb() {
  const dbPath = resolve(tmpdir(), `yoyaku-test-${Date.now()}-${randomBytes(4).toString("hex")}.db`);
  const db = initializeDb(dbPath);
  return { db, dbPath };
}

describe("仮予約（pending reservation）", () => {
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

  it("should create a reservation with pending status", () => {
    const reservation = db
      .insert(schema.reservations)
      .values({
        projectId,
        email: "test@test.com",
        startTime: "10:00",
        endTime: "11:00",
        date: "2026-02-09",
        status: "pending",
      })
      .returning()
      .get();

    expect(reservation.status).toBe("pending");
  });

  it("should allow updating pending to confirmed (approve)", () => {
    const reservation = db
      .insert(schema.reservations)
      .values({
        projectId,
        email: "test@test.com",
        startTime: "10:00",
        endTime: "11:00",
        date: "2026-02-09",
        status: "pending",
      })
      .returning()
      .get();

    db.update(schema.reservations)
      .set({ status: "confirmed" })
      .where(eq(schema.reservations.id, reservation.id))
      .run();

    const updated = db
      .select()
      .from(schema.reservations)
      .where(eq(schema.reservations.id, reservation.id))
      .get();

    expect(updated!.status).toBe("confirmed");
  });

  it("should allow updating pending to rejected (reject)", () => {
    const reservation = db
      .insert(schema.reservations)
      .values({
        projectId,
        email: "test@test.com",
        startTime: "10:00",
        endTime: "11:00",
        date: "2026-02-09",
        status: "pending",
      })
      .returning()
      .get();

    db.update(schema.reservations)
      .set({ status: "rejected" })
      .where(eq(schema.reservations.id, reservation.id))
      .run();

    const updated = db
      .select()
      .from(schema.reservations)
      .where(eq(schema.reservations.id, reservation.id))
      .get();

    expect(updated!.status).toBe("rejected");
  });

  it("pending reservations should not block availability slots", () => {
    // pending予約はavailability計算でブロックしない
    db.insert(schema.reservations)
      .values({
        projectId,
        email: "test@test.com",
        startTime: "10:00",
        endTime: "11:00",
        date: "2026-02-09",
        status: "pending",
      })
      .run();

    const slots = getAvailableSlots(db, projectId, "2026-02-09", 60, 30);

    // 10:00-11:00 のスロットがまだ利用可能であること
    const tenOclockSlot = slots.find((s) => s.start === "10:00");
    expect(tenOclockSlot).toBeDefined();
  });

  it("confirmed reservations should block availability but pending should not", () => {

    // confirmed予約
    db.insert(schema.reservations)
      .values({
        projectId,
        email: "a@test.com",
        startTime: "10:00",
        endTime: "11:00",
        date: "2026-02-09",
        status: "confirmed",
      })
      .run();

    // pending予約（同じ時間帯）
    db.insert(schema.reservations)
      .values({
        projectId,
        email: "b@test.com",
        startTime: "10:00",
        endTime: "11:00",
        date: "2026-02-09",
        status: "pending",
      })
      .run();

    const slots = getAvailableSlots(db, projectId, "2026-02-09", 60, 30);

    // confirmed予約がある10:00-11:00はブロックされる
    const tenOclockSlot = slots.find((s) => s.start === "10:00");
    expect(tenOclockSlot).toBeUndefined();
  });
});
