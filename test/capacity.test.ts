import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { initializeDb } from "../src/infrastructure/database/connection.js";
import { DrizzleProjectRepository } from "../src/infrastructure/repositories/drizzle-project-repository.js";
import { DrizzleResourceRepository, DrizzleResourceGroupRepository } from "../src/infrastructure/repositories/drizzle-resource-repository.js";
import { DrizzleReservationRepository } from "../src/infrastructure/repositories/drizzle-reservation-repository.js";
import { DrizzleRestrictionRepository } from "../src/infrastructure/repositories/drizzle-restriction-repository.js";
import { DrizzleScheduleOverrideRepository } from "../src/infrastructure/repositories/drizzle-schedule-override-repository.js";
import { GetAvailableSlotsUseCase } from "../src/use-cases/reservation-use-cases.js";
import { evaluateCel, type CelContext } from "../src/domain/services/cel-evaluator.js";
import { unlinkSync } from "fs";
import { resolve } from "path";
import { tmpdir } from "os";
import { randomBytes } from "crypto";

function createTestContext() {
  const dbPath = resolve(tmpdir(), `yoyaku-test-${Date.now()}-${randomBytes(4).toString("hex")}.db`);
  const db = initializeDb(dbPath);
  const projectRepo = new DrizzleProjectRepository(db);
  const resourceRepo = new DrizzleResourceRepository(db);
  const resourceGroupRepo = new DrizzleResourceGroupRepository(db);
  const reservationRepo = new DrizzleReservationRepository(db);
  const restrictionRepo = new DrizzleRestrictionRepository(db);
  const scheduleOverrideRepo = new DrizzleScheduleOverrideRepository(db);
  const getAvailableSlots = new GetAvailableSlotsUseCase(
    projectRepo, resourceRepo, resourceGroupRepo,
    reservationRepo, restrictionRepo, scheduleOverrideRepo,
  );
  return { dbPath, projectRepo, resourceRepo, reservationRepo, getAvailableSlots };
}

describe("同時予約受付（capacity）", () => {
  let ctx: ReturnType<typeof createTestContext>;
  let projectId: number;

  beforeEach(() => {
    ctx = createTestContext();
    const project = ctx.projectRepo.create({ name: "テスト" });
    projectId = project.id;
  });

  afterEach(() => {
    try {
      unlinkSync(ctx.dbPath);
    } catch {
      // ignore
    }
  });

  it("should create a resource with capacity", () => {
    const resource = ctx.resourceRepo.create({
      projectId,
      name: "セミナールーム",
      type: "room",
      capacity: 5,
      availableHours: JSON.stringify({ start: "09:00", end: "18:00" }),
      availableDays: JSON.stringify([0, 1, 2, 3, 4, 5, 6]),
    });

    expect(resource.capacity).toBe(5);
  });

  it("should default capacity to 1", () => {
    const resource = ctx.resourceRepo.create({
      projectId,
      name: "田中",
      type: "staff",
      availableHours: JSON.stringify({ start: "09:00", end: "18:00" }),
      availableDays: JSON.stringify([1, 2, 3, 4, 5]),
    });

    expect(resource.capacity).toBe(1);
  });

  it("should allow multiple bookings up to capacity", () => {
    const resource = ctx.resourceRepo.create({
      projectId,
      name: "教室A",
      type: "room",
      capacity: 3,
      availableHours: JSON.stringify({ start: "09:00", end: "18:00" }),
      availableDays: JSON.stringify([0, 1, 2, 3, 4, 5, 6]),
    });

    ctx.reservationRepo.create({
      projectId,
      resourceId: resource.id,
      email: "a@test.com",
      startTime: "10:00",
      endTime: "11:00",
      date: "2026-02-09",
      status: "confirmed",
    });

    ctx.reservationRepo.create({
      projectId,
      resourceId: resource.id,
      email: "b@test.com",
      startTime: "10:00",
      endTime: "11:00",
      date: "2026-02-09",
      status: "confirmed",
    });

    const slots = ctx.getAvailableSlots.execute(projectId, "2026-02-09", 60, 30);
    const tenOclockSlot = slots.find(
      (s) => s.start === "10:00" && s.resourceId === resource.id,
    );
    expect(tenOclockSlot).toBeDefined();
  });

  it("should block when capacity is reached", () => {
    const resource = ctx.resourceRepo.create({
      projectId,
      name: "教室B",
      type: "room",
      capacity: 2,
      availableHours: JSON.stringify({ start: "09:00", end: "18:00" }),
      availableDays: JSON.stringify([0, 1, 2, 3, 4, 5, 6]),
    });

    ctx.reservationRepo.create({
      projectId,
      resourceId: resource.id,
      email: "a@test.com",
      startTime: "10:00",
      endTime: "11:00",
      date: "2026-02-09",
      status: "confirmed",
    });

    ctx.reservationRepo.create({
      projectId,
      resourceId: resource.id,
      email: "b@test.com",
      startTime: "10:00",
      endTime: "11:00",
      date: "2026-02-09",
      status: "confirmed",
    });

    const slots = ctx.getAvailableSlots.execute(projectId, "2026-02-09", 60, 30);
    const tenOclockSlot = slots.find(
      (s) => s.start === "10:00" && s.resourceId === resource.id,
    );
    expect(tenOclockSlot).toBeUndefined();
  });

  it("should still show other time slots when one slot is full", () => {
    const resource = ctx.resourceRepo.create({
      projectId,
      name: "会議室",
      type: "room",
      capacity: 1,
      availableHours: JSON.stringify({ start: "09:00", end: "12:00" }),
      availableDays: JSON.stringify([0, 1, 2, 3, 4, 5, 6]),
    });

    ctx.reservationRepo.create({
      projectId,
      resourceId: resource.id,
      email: "a@test.com",
      startTime: "10:00",
      endTime: "11:00",
      date: "2026-02-09",
      status: "confirmed",
    });

    const slots = ctx.getAvailableSlots.execute(projectId, "2026-02-09", 60, 60);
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

    expect(
      evaluateCel("currentBookings >= resource.capacity", context),
    ).toBe(false);

    context.currentBookings = 5;
    expect(
      evaluateCel("currentBookings >= resource.capacity", context),
    ).toBe(true);
  });
});
