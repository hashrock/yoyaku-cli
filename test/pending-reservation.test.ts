import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { initializeDb } from "../src/infrastructure/database/connection.js";
import { DrizzleProjectRepository } from "../src/infrastructure/repositories/drizzle-project-repository.js";
import { DrizzleResourceRepository, DrizzleResourceGroupRepository } from "../src/infrastructure/repositories/drizzle-resource-repository.js";
import { DrizzleReservationRepository } from "../src/infrastructure/repositories/drizzle-reservation-repository.js";
import { DrizzleRestrictionRepository } from "../src/infrastructure/repositories/drizzle-restriction-repository.js";
import { DrizzleScheduleOverrideRepository } from "../src/infrastructure/repositories/drizzle-schedule-override-repository.js";
import { GetAvailableSlotsUseCase } from "../src/use-cases/reservation-use-cases.js";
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
  return { dbPath, projectRepo, reservationRepo, getAvailableSlots };
}

describe("仮予約（pending reservation）", () => {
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

  it("should create a reservation with pending status", () => {
    const reservation = ctx.reservationRepo.create({
      projectId,
      email: "test@test.com",
      startTime: "10:00",
      endTime: "11:00",
      date: "2026-02-09",
      status: "pending",
    });

    expect(reservation.status).toBe("pending");
  });

  it("should allow updating pending to confirmed (approve)", () => {
    const reservation = ctx.reservationRepo.create({
      projectId,
      email: "test@test.com",
      startTime: "10:00",
      endTime: "11:00",
      date: "2026-02-09",
      status: "pending",
    });

    ctx.reservationRepo.updateStatus(reservation.id, "confirmed");

    const updated = ctx.reservationRepo.findById(reservation.id);
    expect(updated!.status).toBe("confirmed");
  });

  it("should allow updating pending to rejected (reject)", () => {
    const reservation = ctx.reservationRepo.create({
      projectId,
      email: "test@test.com",
      startTime: "10:00",
      endTime: "11:00",
      date: "2026-02-09",
      status: "pending",
    });

    ctx.reservationRepo.updateStatus(reservation.id, "rejected");

    const updated = ctx.reservationRepo.findById(reservation.id);
    expect(updated!.status).toBe("rejected");
  });

  it("pending reservations should not block availability slots", () => {
    ctx.reservationRepo.create({
      projectId,
      email: "test@test.com",
      startTime: "10:00",
      endTime: "11:00",
      date: "2026-02-09",
      status: "pending",
    });

    const slots = ctx.getAvailableSlots.execute(projectId, "2026-02-09", 60, 30);

    const tenOclockSlot = slots.find((s) => s.start === "10:00");
    expect(tenOclockSlot).toBeDefined();
  });

  it("confirmed reservations should block availability but pending should not", () => {
    ctx.reservationRepo.create({
      projectId,
      email: "a@test.com",
      startTime: "10:00",
      endTime: "11:00",
      date: "2026-02-09",
      status: "confirmed",
    });

    ctx.reservationRepo.create({
      projectId,
      email: "b@test.com",
      startTime: "10:00",
      endTime: "11:00",
      date: "2026-02-09",
      status: "pending",
    });

    const slots = ctx.getAvailableSlots.execute(projectId, "2026-02-09", 60, 30);

    const tenOclockSlot = slots.find((s) => s.start === "10:00");
    expect(tenOclockSlot).toBeUndefined();
  });
});
