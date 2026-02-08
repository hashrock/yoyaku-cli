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

  describe("Project business hours", () => {
    it("should use project business hours as default", () => {
      // プロジェクトを営業時間付きで作り直す
      const project2 = db
        .insert(schema.projects)
        .values({
          name: "テスト2",
          businessHours: JSON.stringify({ start: "09:00", end: "20:00" }),
        })
        .returning()
        .get();

      const slots = getAvailableSlots(
        db,
        project2.id,
        "2026-02-09",
        60,
        30,
      );

      // リソースなし時は営業時間 9:00-20:00 でスロット生成
      expect(slots[0].start).toBe("09:00");
      expect(slots[slots.length - 1].start).toBe("19:00");
      expect(slots[slots.length - 1].end).toBe("20:00");
    });

    it("should use project business hours as resource fallback", () => {
      const project2 = db
        .insert(schema.projects)
        .values({
          name: "テスト2",
          businessHours: JSON.stringify({ start: "09:00", end: "20:00" }),
        })
        .returning()
        .get();

      // availableHoursを指定しないリソース
      db.insert(schema.resources)
        .values({
          projectId: project2.id,
          name: "従業員X",
          type: "staff",
          availableDays: JSON.stringify([0, 1, 2, 3, 4, 5, 6]),
        })
        .run();

      const slots = getAvailableSlots(
        db,
        project2.id,
        "2026-02-09",
        60,
        30,
      );

      // プロジェクトの営業時間 9:00-20:00 がデフォルトとして使われる
      expect(slots[0].start).toBe("09:00");
      expect(slots[slots.length - 1].start).toBe("19:00");
      expect(slots[slots.length - 1].end).toBe("20:00");
    });
  });

  describe("Multiple time ranges (breaks)", () => {
    it("should support array format for availableHours", () => {
      // 従業員A: 9:00-12:00 と 13:00-20:00（12:00-13:00が休憩）
      db.insert(schema.resources)
        .values({
          projectId,
          name: "従業員A",
          type: "staff",
          availableHours: JSON.stringify([
            { start: "09:00", end: "12:00" },
            { start: "13:00", end: "20:00" },
          ]),
          availableDays: JSON.stringify([0, 1, 2, 3, 4, 5, 6]),
        })
        .run();

      const slots = getAvailableSlots(db, projectId, "2026-02-09", 60, 30);

      // 12:00-13:00 に重なるスロットがないことを確認
      const breakSlots = slots.filter((s) => {
        const startMin =
          Number(s.start.split(":")[0]) * 60 + Number(s.start.split(":")[1]);
        const endMin =
          Number(s.end.split(":")[0]) * 60 + Number(s.end.split(":")[1]);
        // 12:00(720) - 13:00(780) と重なるスロット
        return startMin < 780 && endMin > 720;
      });

      // 11:00-12:00 はOK（endMin=720で休憩開始ちょうど）、
      // 12:00-13:00, 12:30-13:30 はダメ、13:00-14:00 はOK
      for (const slot of breakSlots) {
        const endMin =
          Number(slot.end.split(":")[0]) * 60 +
          Number(slot.end.split(":")[1]);
        // 12:00ちょうどに終わるスロット(11:00-12:00)は許可
        expect(endMin).toBeLessThanOrEqual(720);
      }

      // 午前スロットが存在する
      const morningSlots = slots.filter((s) => {
        const h = Number(s.start.split(":")[0]);
        return h < 12;
      });
      expect(morningSlots.length).toBeGreaterThan(0);

      // 午後スロットが存在する
      const afternoonSlots = slots.filter((s) => {
        const h = Number(s.start.split(":")[0]);
        return h >= 13;
      });
      expect(afternoonSlots.length).toBeGreaterThan(0);
    });

    it("should handle different break times per employee via separate ranges", () => {
      // 従業員A: 休憩12:00-13:00
      db.insert(schema.resources)
        .values({
          projectId,
          name: "従業員A",
          type: "staff",
          availableHours: JSON.stringify([
            { start: "09:00", end: "12:00" },
            { start: "13:00", end: "18:00" },
          ]),
          availableDays: JSON.stringify([0, 1, 2, 3, 4, 5, 6]),
        })
        .run();

      // 従業員B: 休憩13:00-14:00
      db.insert(schema.resources)
        .values({
          projectId,
          name: "従業員B",
          type: "staff",
          availableHours: JSON.stringify([
            { start: "09:00", end: "13:00" },
            { start: "14:00", end: "18:00" },
          ]),
          availableDays: JSON.stringify([0, 1, 2, 3, 4, 5, 6]),
        })
        .run();

      const slots = getAvailableSlots(db, projectId, "2026-02-09", 60, 30);

      // 12:00台に従業員Aのスロットはない
      const aSlots12 = slots.filter(
        (s) =>
          s.resourceName === "従業員A" &&
          Number(s.start.split(":")[0]) === 12,
      );
      expect(aSlots12).toHaveLength(0);

      // 12:00台に従業員Bのスロットはある
      const bSlots12 = slots.filter(
        (s) =>
          s.resourceName === "従業員B" &&
          Number(s.start.split(":")[0]) === 12,
      );
      expect(bSlots12.length).toBeGreaterThan(0);

      // 13:00台に従業員Aのスロットはある
      const aSlots13 = slots.filter(
        (s) =>
          s.resourceName === "従業員A" &&
          Number(s.start.split(":")[0]) === 13,
      );
      expect(aSlots13.length).toBeGreaterThan(0);

      // 13:00台に従業員Bのスロットはない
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
      // 従業員C: 木金のみ午後
      const resource = db
        .insert(schema.resources)
        .values({
          projectId,
          name: "従業員C",
          type: "staff",
          availableHours: JSON.stringify({ start: "13:00", end: "18:00" }),
          availableDays: JSON.stringify([4, 5]), // 木金のみ
        })
        .returning()
        .get();

      // 2026-02-09 は月曜 → 通常なら出勤しない
      const normalSlots = getAvailableSlots(
        db,
        projectId,
        "2026-02-09",
        60,
        30,
      );
      expect(normalSlots).toHaveLength(0);

      // オーバーライドで月曜午後出勤を追加
      db.insert(schema.scheduleOverrides)
        .values({
          resourceId: resource.id,
          date: "2026-02-09",
          available: true,
          availableHours: JSON.stringify({ start: "13:00", end: "18:00" }),
        })
        .run();

      const overrideSlots = getAvailableSlots(
        db,
        projectId,
        "2026-02-09",
        60,
        30,
      );
      expect(overrideSlots.length).toBeGreaterThan(0);

      // 全て13:00以降のスロット
      for (const slot of overrideSlots) {
        const h = Number(slot.start.split(":")[0]);
        expect(h).toBeGreaterThanOrEqual(13);
      }
    });

    it("should mark resource as unavailable via off override", () => {
      // 従業員: 毎日出勤
      const resource = db
        .insert(schema.resources)
        .values({
          projectId,
          name: "従業員D",
          type: "staff",
          availableHours: JSON.stringify({ start: "09:00", end: "18:00" }),
          availableDays: JSON.stringify([0, 1, 2, 3, 4, 5, 6]),
        })
        .returning()
        .get();

      // 通常はスロットあり
      const normalSlots = getAvailableSlots(
        db,
        projectId,
        "2026-02-09",
        60,
        30,
      );
      expect(normalSlots.length).toBeGreaterThan(0);

      // 休みオーバーライド
      db.insert(schema.scheduleOverrides)
        .values({
          resourceId: resource.id,
          date: "2026-02-09",
          available: false,
        })
        .run();

      const offSlots = getAvailableSlots(
        db,
        projectId,
        "2026-02-09",
        60,
        30,
      );
      expect(offSlots).toHaveLength(0);
    });

    it("should use override hours when specified", () => {
      // 従業員: 通常9:00-18:00
      const resource = db
        .insert(schema.resources)
        .values({
          projectId,
          name: "従業員E",
          type: "staff",
          availableHours: JSON.stringify({ start: "09:00", end: "18:00" }),
          availableDays: JSON.stringify([0, 1, 2, 3, 4, 5, 6]),
        })
        .returning()
        .get();

      // オーバーライドで午後のみに変更
      db.insert(schema.scheduleOverrides)
        .values({
          resourceId: resource.id,
          date: "2026-02-09",
          available: true,
          availableHours: JSON.stringify({ start: "13:00", end: "18:00" }),
        })
        .run();

      const slots = getAvailableSlots(
        db,
        projectId,
        "2026-02-09",
        60,
        30,
      );

      // 午前のスロットがない
      for (const slot of slots) {
        const h = Number(slot.start.split(":")[0]);
        expect(h).toBeGreaterThanOrEqual(13);
      }
    });
  });

  describe("Full scenario: salon with breaks and irregular shifts", () => {
    it("should handle the complete employee scheduling scenario", () => {
      // プロジェクト: 営業時間 9:00-20:00
      const salon = db
        .insert(schema.projects)
        .values({
          name: "サロン",
          businessHours: JSON.stringify({ start: "09:00", end: "20:00" }),
        })
        .returning()
        .get();

      // 従業員A: 毎日出勤、休憩12:00-13:00
      db.insert(schema.resources)
        .values({
          projectId: salon.id,
          name: "従業員A",
          type: "staff",
          availableHours: JSON.stringify([
            { start: "09:00", end: "12:00" },
            { start: "13:00", end: "20:00" },
          ]),
          availableDays: JSON.stringify([0, 1, 2, 3, 4, 5, 6]),
        })
        .run();

      // 従業員B: 毎日出勤、休憩13:00-14:00
      db.insert(schema.resources)
        .values({
          projectId: salon.id,
          name: "従業員B",
          type: "staff",
          availableHours: JSON.stringify([
            { start: "09:00", end: "13:00" },
            { start: "14:00", end: "20:00" },
          ]),
          availableDays: JSON.stringify([0, 1, 2, 3, 4, 5, 6]),
        })
        .run();

      // 従業員C: 木金午後のみ
      const empC = db
        .insert(schema.resources)
        .values({
          projectId: salon.id,
          name: "従業員C",
          type: "staff",
          availableHours: JSON.stringify({ start: "13:00", end: "20:00" }),
          availableDays: JSON.stringify([4, 5]),
        })
        .returning()
        .get();

      // 従業員Cの不定期出勤: 2026-02-09(月)の午後
      db.insert(schema.scheduleOverrides)
        .values({
          resourceId: empC.id,
          date: "2026-02-09",
          available: true,
          availableHours: JSON.stringify({ start: "13:00", end: "20:00" }),
        })
        .run();

      // 月曜日のスロットを確認
      const mondaySlots = getAvailableSlots(
        db,
        salon.id,
        "2026-02-09",
        60,
        30,
      );

      // 従業員Aのスロット: 12時台なし
      const aSlotsAt12 = mondaySlots.filter(
        (s) =>
          s.resourceName === "従業員A" &&
          Number(s.start.split(":")[0]) === 12,
      );
      expect(aSlotsAt12).toHaveLength(0);

      // 従業員Bのスロット: 13時台なし
      const bSlotsAt13 = mondaySlots.filter(
        (s) =>
          s.resourceName === "従業員B" &&
          Number(s.start.split(":")[0]) === 13,
      );
      expect(bSlotsAt13).toHaveLength(0);

      // 従業員C: 月曜でもオーバーライドで出勤 → スロットあり
      const cSlots = mondaySlots.filter(
        (s) => s.resourceName === "従業員C",
      );
      expect(cSlots.length).toBeGreaterThan(0);

      // 従業員Cは午後のみ
      for (const slot of cSlots) {
        const h = Number(slot.start.split(":")[0]);
        expect(h).toBeGreaterThanOrEqual(13);
      }

      // 従業員Cは通常は水曜出勤しない
      const wednesdaySlots = getAvailableSlots(
        db,
        salon.id,
        "2026-02-11", // 水曜
        60,
        30,
      );
      const cWedSlots = wednesdaySlots.filter(
        (s) => s.resourceName === "従業員C",
      );
      expect(cWedSlots).toHaveLength(0);

      // 木曜は通常通り出勤
      const thursdaySlots = getAvailableSlots(
        db,
        salon.id,
        "2026-02-12", // 木曜
        60,
        30,
      );
      const cThuSlots = thursdaySlots.filter(
        (s) => s.resourceName === "従業員C",
      );
      expect(cThuSlots.length).toBeGreaterThan(0);
    });
  });
});
