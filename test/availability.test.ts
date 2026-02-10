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
  return { dbPath, projectRepo, resourceRepo, reservationRepo, restrictionRepo, scheduleOverrideRepo, getAvailableSlots };
}

describe("Availability", () => {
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

  it("should return default slots (9:00-18:00) when no resources exist", () => {
    const slots = ctx.getAvailableSlots.execute(projectId, "2026-02-09", 60, 30);

    expect(slots.length).toBeGreaterThan(0);
    expect(slots[0].start).toBe("09:00");
    expect(slots[0].end).toBe("10:00");
    expect(slots[slots.length - 1].start).toBe("17:00");
    expect(slots[slots.length - 1].end).toBe("18:00");
  });

  it("should exclude time slots with existing reservations", () => {
    ctx.reservationRepo.create({
      projectId,
      email: "test@test.com",
      startTime: "10:00",
      endTime: "11:00",
      date: "2026-02-09",
      status: "confirmed",
    });

    const slots = ctx.getAvailableSlots.execute(projectId, "2026-02-09", 60, 30);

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
    ctx.resourceRepo.create({
      projectId,
      name: "席A",
      type: "seat",
      availability: JSON.stringify({
        strategy: "simple",
        hours: { start: "11:00", end: "14:00" },
        days: [0, 1, 2, 3, 4, 5, 6],
      }),
    });

    const slots = ctx.getAvailableSlots.execute(projectId, "2026-02-09", 60, 30);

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
    ctx.resourceRepo.create({
      projectId,
      name: "田中",
      type: "staff",
      availability: JSON.stringify({
        strategy: "simple",
        hours: { start: "09:00", end: "18:00" },
        days: [1, 2, 3, 4, 5],
      }),
    });

    const sundaySlots = ctx.getAvailableSlots.execute(projectId, "2026-02-08", 60, 30);
    expect(sundaySlots).toHaveLength(0);

    const mondaySlots = ctx.getAvailableSlots.execute(projectId, "2026-02-09", 60, 30);
    expect(mondaySlots.length).toBeGreaterThan(0);
  });

  it("should apply CEL deny restrictions", () => {
    ctx.restrictionRepo.create({
      projectId,
      name: "朝制限",
      expression: "reservation.startHour < 10",
      type: "deny",
      combineMode: "and",
      priority: 0,
    });

    const slots = ctx.getAvailableSlots.execute(projectId, "2026-02-09", 60, 30);

    for (const slot of slots) {
      const startHour = Number(slot.start.split(":")[0]);
      expect(startHour).toBeGreaterThanOrEqual(10);
    }
  });

  describe("Project business hours", () => {
    it("should use project business hours as default", () => {
      const project2 = ctx.projectRepo.create({
        name: "テスト2",
        businessHours: JSON.stringify({ start: "09:00", end: "20:00" }),
      });

      const slots = ctx.getAvailableSlots.execute(project2.id, "2026-02-09", 60, 30);

      expect(slots[0].start).toBe("09:00");
      expect(slots[slots.length - 1].start).toBe("19:00");
      expect(slots[slots.length - 1].end).toBe("20:00");
    });

    it("should use project business hours as resource fallback", () => {
      const project2 = ctx.projectRepo.create({
        name: "テスト2",
        businessHours: JSON.stringify({ start: "09:00", end: "20:00" }),
      });

      ctx.resourceRepo.create({
        projectId: project2.id,
        name: "従業員X",
        type: "staff",
        availability: JSON.stringify({
          strategy: "simple",
          hours: { start: "09:00", end: "20:00" },
          days: [0, 1, 2, 3, 4, 5, 6],
        }),
      });

      const slots = ctx.getAvailableSlots.execute(project2.id, "2026-02-09", 60, 30);

      expect(slots[0].start).toBe("09:00");
      expect(slots[slots.length - 1].start).toBe("19:00");
      expect(slots[slots.length - 1].end).toBe("20:00");
    });
  });

  describe("Multiple time ranges (breaks)", () => {
    it("should support array format for availableHours", () => {
      ctx.resourceRepo.create({
        projectId,
        name: "従業員A",
        type: "staff",
        availability: JSON.stringify({
          strategy: "simple",
          hours: [
            { start: "09:00", end: "12:00" },
            { start: "13:00", end: "20:00" },
          ],
          days: [0, 1, 2, 3, 4, 5, 6],
        }),
      });

      const slots = ctx.getAvailableSlots.execute(projectId, "2026-02-09", 60, 30);

      const breakSlots = slots.filter((s) => {
        const startMin =
          Number(s.start.split(":")[0]) * 60 + Number(s.start.split(":")[1]);
        const endMin =
          Number(s.end.split(":")[0]) * 60 + Number(s.end.split(":")[1]);
        return startMin < 780 && endMin > 720;
      });

      for (const slot of breakSlots) {
        const endMin =
          Number(slot.end.split(":")[0]) * 60 +
          Number(slot.end.split(":")[1]);
        expect(endMin).toBeLessThanOrEqual(720);
      }

      const morningSlots = slots.filter((s) => {
        const h = Number(s.start.split(":")[0]);
        return h < 12;
      });
      expect(morningSlots.length).toBeGreaterThan(0);

      const afternoonSlots = slots.filter((s) => {
        const h = Number(s.start.split(":")[0]);
        return h >= 13;
      });
      expect(afternoonSlots.length).toBeGreaterThan(0);
    });

    it("should handle different break times per employee via separate ranges", () => {
      ctx.resourceRepo.create({
        projectId,
        name: "従業員A",
        type: "staff",
        availability: JSON.stringify({
          strategy: "simple",
          hours: [
            { start: "09:00", end: "12:00" },
            { start: "13:00", end: "18:00" },
          ],
          days: [0, 1, 2, 3, 4, 5, 6],
        }),
      });

      ctx.resourceRepo.create({
        projectId,
        name: "従業員B",
        type: "staff",
        availability: JSON.stringify({
          strategy: "simple",
          hours: [
            { start: "09:00", end: "13:00" },
            { start: "14:00", end: "18:00" },
          ],
          days: [0, 1, 2, 3, 4, 5, 6],
        }),
      });

      const slots = ctx.getAvailableSlots.execute(projectId, "2026-02-09", 60, 30);

      const aSlots12 = slots.filter(
        (s) =>
          s.resourceName === "従業員A" &&
          Number(s.start.split(":")[0]) === 12,
      );
      expect(aSlots12).toHaveLength(0);

      const bSlots12 = slots.filter(
        (s) =>
          s.resourceName === "従業員B" &&
          Number(s.start.split(":")[0]) === 12,
      );
      expect(bSlots12.length).toBeGreaterThan(0);

      const aSlots13 = slots.filter(
        (s) =>
          s.resourceName === "従業員A" &&
          Number(s.start.split(":")[0]) === 13,
      );
      expect(aSlots13.length).toBeGreaterThan(0);

      const bSlots13 = slots.filter(
        (s) =>
          s.resourceName === "従業員B" &&
          Number(s.start.split(":")[0]) === 13,
      );
      expect(bSlots13).toHaveLength(0);
    });
  });

  describe("Schedule overrides", () => {
    it("should allow resource to work on normally off days via override", () => {
      const resource = ctx.resourceRepo.create({
        projectId,
        name: "従業員C",
        type: "staff",
        availability: JSON.stringify({
          strategy: "simple",
          hours: { start: "13:00", end: "18:00" },
          days: [4, 5],
        }),
      });

      const normalSlots = ctx.getAvailableSlots.execute(projectId, "2026-02-09", 60, 30);
      expect(normalSlots).toHaveLength(0);

      ctx.scheduleOverrideRepo.create({
        resourceId: resource.id,
        date: "2026-02-09",
        available: true,
        availableHours: JSON.stringify({ start: "13:00", end: "18:00" }),
      });

      const overrideSlots = ctx.getAvailableSlots.execute(projectId, "2026-02-09", 60, 30);
      expect(overrideSlots.length).toBeGreaterThan(0);

      for (const slot of overrideSlots) {
        const h = Number(slot.start.split(":")[0]);
        expect(h).toBeGreaterThanOrEqual(13);
      }
    });

    it("should mark resource as unavailable via off override", () => {
      const resource = ctx.resourceRepo.create({
        projectId,
        name: "従業員D",
        type: "staff",
        availability: JSON.stringify({
          strategy: "simple",
          hours: { start: "09:00", end: "18:00" },
          days: [0, 1, 2, 3, 4, 5, 6],
        }),
      });

      const normalSlots = ctx.getAvailableSlots.execute(projectId, "2026-02-09", 60, 30);
      expect(normalSlots.length).toBeGreaterThan(0);

      ctx.scheduleOverrideRepo.create({
        resourceId: resource.id,
        date: "2026-02-09",
        available: false,
      });

      const offSlots = ctx.getAvailableSlots.execute(projectId, "2026-02-09", 60, 30);
      expect(offSlots).toHaveLength(0);
    });

    it("should use override hours when specified", () => {
      const resource = ctx.resourceRepo.create({
        projectId,
        name: "従業員E",
        type: "staff",
        availability: JSON.stringify({
          strategy: "simple",
          hours: { start: "09:00", end: "18:00" },
          days: [0, 1, 2, 3, 4, 5, 6],
        }),
      });

      ctx.scheduleOverrideRepo.create({
        resourceId: resource.id,
        date: "2026-02-09",
        available: true,
        availableHours: JSON.stringify({ start: "13:00", end: "18:00" }),
      });

      const slots = ctx.getAvailableSlots.execute(projectId, "2026-02-09", 60, 30);

      for (const slot of slots) {
        const h = Number(slot.start.split(":")[0]);
        expect(h).toBeGreaterThanOrEqual(13);
      }
    });
  });

  describe("Full scenario: salon with breaks and irregular shifts", () => {
    it("should handle the complete employee scheduling scenario", () => {
      const salon = ctx.projectRepo.create({
        name: "サロン",
        businessHours: JSON.stringify({ start: "09:00", end: "20:00" }),
      });

      ctx.resourceRepo.create({
        projectId: salon.id,
        name: "従業員A",
        type: "staff",
        availability: JSON.stringify({
          strategy: "simple",
          hours: [
            { start: "09:00", end: "12:00" },
            { start: "13:00", end: "20:00" },
          ],
          days: [0, 1, 2, 3, 4, 5, 6],
        }),
      });

      ctx.resourceRepo.create({
        projectId: salon.id,
        name: "従業員B",
        type: "staff",
        availability: JSON.stringify({
          strategy: "simple",
          hours: [
            { start: "09:00", end: "13:00" },
            { start: "14:00", end: "20:00" },
          ],
          days: [0, 1, 2, 3, 4, 5, 6],
        }),
      });

      const empC = ctx.resourceRepo.create({
        projectId: salon.id,
        name: "従業員C",
        type: "staff",
        availability: JSON.stringify({
          strategy: "simple",
          hours: { start: "13:00", end: "20:00" },
          days: [4, 5],
        }),
      });

      ctx.scheduleOverrideRepo.create({
        resourceId: empC.id,
        date: "2026-02-09",
        available: true,
        availableHours: JSON.stringify({ start: "13:00", end: "20:00" }),
      });

      const mondaySlots = ctx.getAvailableSlots.execute(salon.id, "2026-02-09", 60, 30);

      const aSlotsAt12 = mondaySlots.filter(
        (s) =>
          s.resourceName === "従業員A" &&
          Number(s.start.split(":")[0]) === 12,
      );
      expect(aSlotsAt12).toHaveLength(0);

      const bSlotsAt13 = mondaySlots.filter(
        (s) =>
          s.resourceName === "従業員B" &&
          Number(s.start.split(":")[0]) === 13,
      );
      expect(bSlotsAt13).toHaveLength(0);

      const cSlots = mondaySlots.filter(
        (s) => s.resourceName === "従業員C",
      );
      expect(cSlots.length).toBeGreaterThan(0);

      for (const slot of cSlots) {
        const h = Number(slot.start.split(":")[0]);
        expect(h).toBeGreaterThanOrEqual(13);
      }

      const wednesdaySlots = ctx.getAvailableSlots.execute(salon.id, "2026-02-11", 60, 30);
      const cWedSlots = wednesdaySlots.filter(
        (s) => s.resourceName === "従業員C",
      );
      expect(cWedSlots).toHaveLength(0);

      const thursdaySlots = ctx.getAvailableSlots.execute(salon.id, "2026-02-12", 60, 30);
      const cThuSlots = thursdaySlots.filter(
        (s) => s.resourceName === "従業員C",
      );
      expect(cThuSlots.length).toBeGreaterThan(0);
    });
  });
});
