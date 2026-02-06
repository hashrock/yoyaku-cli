import { describe, it, expect } from "vitest";
import { evaluateCel, type CelContext } from "../src/lib/cel.js";

describe("CEL evaluation", () => {
  it("should evaluate simple comparison", () => {
    const context: CelContext = {
      reservation: {
        startHour: 9,
        startMinute: 0,
        endHour: 10,
        endMinute: 0,
        dayOfWeek: 1,
        date: "2026-02-09",
      },
    };

    expect(evaluateCel("reservation.startHour < 10", context)).toBe(true);
    expect(evaluateCel("reservation.startHour >= 10", context)).toBe(false);
  });

  it("should evaluate day of week check", () => {
    const weekdayContext: CelContext = {
      reservation: {
        startHour: 10,
        startMinute: 0,
        endHour: 11,
        endMinute: 0,
        dayOfWeek: 3, // Wednesday
        date: "2026-02-11",
      },
    };

    const weekendContext: CelContext = {
      reservation: {
        startHour: 10,
        startMinute: 0,
        endHour: 11,
        endMinute: 0,
        dayOfWeek: 0, // Sunday
        date: "2026-02-08",
      },
    };

    const expr =
      "reservation.dayOfWeek == 0 || reservation.dayOfWeek == 6";
    expect(evaluateCel(expr, weekdayContext)).toBe(false);
    expect(evaluateCel(expr, weekendContext)).toBe(true);
  });

  it("should evaluate resource type check", () => {
    const context: CelContext = {
      resource: {
        type: "staff",
        name: "田中",
        group: "スタイリスト",
      },
      reservation: {
        startHour: 10,
        startMinute: 0,
        endHour: 11,
        endMinute: 0,
        dayOfWeek: 1,
        date: "2026-02-09",
      },
    };

    expect(evaluateCel('resource.type == "staff"', context)).toBe(true);
    expect(evaluateCel('resource.type == "seat"', context)).toBe(false);
  });

  it("should evaluate booking count", () => {
    const context: CelContext = {
      currentBookings: 5,
      reservation: {
        startHour: 10,
        startMinute: 0,
        endHour: 11,
        endMinute: 0,
        dayOfWeek: 1,
        date: "2026-02-09",
      },
    };

    expect(evaluateCel("currentBookings >= 5", context)).toBe(true);
    expect(evaluateCel("currentBookings < 3", context)).toBe(false);
  });

  it("should return false for invalid expressions", () => {
    const context: CelContext = {};
    expect(evaluateCel("invalid!!!expression", context)).toBe(false);
  });
});
