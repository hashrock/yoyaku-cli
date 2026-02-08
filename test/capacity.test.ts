import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { initializeDb, schema } from "../src/db/index.js";
import { getAvailableSlots } from "../src/lib/availability.js";
import { evaluateCel, type CelContext } from "../src/lib/cel.js";
import { unlinkSync } from "fs";
import { resolve } from "path";
import { tmpdir } from "os";
import { randomBytes } from "crypto";

function createTestDb() {
  const dbPath = resolve(tmpdir(), `yoyaku-test-${Date.now()}-${randomBytes(4).toString("hex")}.db`);
  const db = initializeDb(dbPath);
  return { db, dbPath };
}

describe("同時予約受付（capacity）", () => {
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

  it("should create a resource with capacity", () => {
    const resource = db
      .insert(schema.resources)
      .values({
        projectId,
        name: "セミナールーム",
        type: "room",
        capacity: 5,
        availableHours: JSON.stringify({ start: "09:00", end: "18:00" }),
        availableDays: JSON.stringify([0, 1, 2, 3, 4, 5, 6]),
      })
      .returning()
      .get();

    expect(resource.capacity).toBe(5);
  });

  it("should default capacity to 1", () => {
    const resource = db
      .insert(schema.resources)
      .values({
        projectId,
        name: "田中",
        type: "staff",
        availableHours: JSON.stringify({ start: "09:00", end: "18:00" }),
        availableDays: JSON.stringify([1, 2, 3, 4, 5]),
      })
      .returning()
      .get();

    expect(resource.capacity).toBe(1);
  });

  it("should allow multiple bookings up to capacity", () => {
    db.insert(schema.resources)
      .values({
        projectId,
        name: "教室A",
        type: "room",
        capacity: 3,
        availableHours: JSON.stringify({ start: "09:00", end: "18:00" }),
        availableDays: JSON.stringify([0, 1, 2, 3, 4, 5, 6]),
      })
      .run();

    const resource = db.select().from(schema.resources).all()[0];

    // 同じ時間帯に2件の予約を入れる
    db.insert(schema.reservations)
      .values({
        projectId,
        resourceId: resource.id,
        email: "a@test.com",
        startTime: "10:00",
        endTime: "11:00",
        date: "2026-02-09",
        status: "confirmed",
      })
      .run();

    db.insert(schema.reservations)
      .values({
        projectId,
        resourceId: resource.id,
        email: "b@test.com",
        startTime: "10:00",
        endTime: "11:00",
        date: "2026-02-09",
        status: "confirmed",
      })
      .run();

    // capacity=3なのでまだ10:00のスロットが利用可能
    const slots = getAvailableSlots(db, projectId, "2026-02-09", 60, 30);
    const tenOclockSlot = slots.find(
      (s) => s.start === "10:00" && s.resourceId === resource.id,
    );
    expect(tenOclockSlot).toBeDefined();
  });

  it("should block when capacity is reached", () => {
    db.insert(schema.resources)
      .values({
        projectId,
        name: "教室B",
        type: "room",
        capacity: 2,
        availableHours: JSON.stringify({ start: "09:00", end: "18:00" }),
        availableDays: JSON.stringify([0, 1, 2, 3, 4, 5, 6]),
      })
      .run();

    const resource = db.select().from(schema.resources).all()[0];

    // capacity=2の教室に2件予約
    db.insert(schema.reservations)
      .values({
        projectId,
        resourceId: resource.id,
        email: "a@test.com",
        startTime: "10:00",
        endTime: "11:00",
        date: "2026-02-09",
        status: "confirmed",
      })
      .run();

    db.insert(schema.reservations)
      .values({
        projectId,
        resourceId: resource.id,
        email: "b@test.com",
        startTime: "10:00",
        endTime: "11:00",
        date: "2026-02-09",
        status: "confirmed",
      })
      .run();

    // capacity=2で2件埋まっているので10:00のスロットは利用不可
    const slots = getAvailableSlots(db, projectId, "2026-02-09", 60, 30);
    const tenOclockSlot = slots.find(
      (s) => s.start === "10:00" && s.resourceId === resource.id,
    );
    expect(tenOclockSlot).toBeUndefined();
  });

  it("should still show other time slots when one slot is full", () => {
    db.insert(schema.resources)
      .values({
        projectId,
        name: "会議室",
        type: "room",
        capacity: 1,
        availableHours: JSON.stringify({ start: "09:00", end: "12:00" }),
        availableDays: JSON.stringify([0, 1, 2, 3, 4, 5, 6]),
      })
      .run();

    const resource = db.select().from(schema.resources).all()[0];

    db.insert(schema.reservations)
      .values({
        projectId,
        resourceId: resource.id,
        email: "a@test.com",
        startTime: "10:00",
        endTime: "11:00",
        date: "2026-02-09",
        status: "confirmed",
      })
      .run();

    const slots = getAvailableSlots(db, projectId, "2026-02-09", 60, 60);
    // 10:00は埋まっているが、09:00と11:00は空いている
    expect(slots.find((s) => s.start === "09:00")).toBeDefined();
    expect(slots.find((s) => s.start === "10:00")).toBeUndefined();
    expect(slots.find((s) => s.start === "11:00")).toBeDefined();
  });

  it("CEL should have access to resource.capacity", () => {
    const context: CelContext = {
      resource: {
        type: "room",
        name: "教室A",
        capacity: 5,
      },
      currentBookings: 4,
      reservation: {
        startHour: 10,
        startMinute: 0,
        endHour: 11,
        endMinute: 0,
        dayOfWeek: 1,
        date: "2026-02-09",
      },
    };

    // currentBookings < resource.capacity の式で制御可能
    expect(
      evaluateCel("currentBookings >= resource.capacity", context),
    ).toBe(false); // 4 >= 5 は false

    context.currentBookings = 5;
    expect(
      evaluateCel("currentBookings >= resource.capacity", context),
    ).toBe(true); // 5 >= 5 は true
  });
});
