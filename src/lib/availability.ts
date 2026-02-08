import { eq, and } from "drizzle-orm";
import type { BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import * as schema from "../db/schema.js";
import { evaluateCel, type CelContext } from "./cel.js";

interface TimeSlot {
  start: string; // "HH:MM"
  end: string; // "HH:MM"
}

interface TimeRange {
  start: string;
  end: string;
}

interface AvailableSlot extends TimeSlot {
  resourceId: number | null;
  resourceName: string | null;
}

function parseTime(time: string): { hour: number; minute: number } {
  const [h, m] = time.split(":").map(Number);
  return { hour: h, minute: m };
}

function timeToMinutes(time: string): number {
  const { hour, minute } = parseTime(time);
  return hour * 60 + minute;
}

function minutesToTime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/**
 * availableHours JSON を TimeRange[] に正規化する
 * 単一オブジェクト { start, end } も配列 [{ start, end }, ...] も受け付ける
 */
function parseAvailableHours(json: string): TimeRange[] {
  const parsed = JSON.parse(json);
  if (Array.isArray(parsed)) {
    return parsed as TimeRange[];
  }
  return [parsed as TimeRange];
}

/**
 * 指定日の予約可能時間帯を取得する
 */
export function getAvailableSlots(
  db: BetterSQLite3Database<typeof schema>,
  projectId: number,
  date: string,
  durationMinutes: number = 60,
  slotIntervalMinutes: number = 30,
): AvailableSlot[] {
  // プロジェクト取得（営業時間のため）
  const project = db
    .select()
    .from(schema.projects)
    .where(eq(schema.projects.id, projectId))
    .get();

  // プロジェクトレベルのデフォルト営業時間
  let defaultStart = 9 * 60;
  let defaultEnd = 18 * 60;
  if (project?.businessHours) {
    const bh = JSON.parse(project.businessHours) as TimeRange;
    defaultStart = timeToMinutes(bh.start);
    defaultEnd = timeToMinutes(bh.end);
  }

  // リソース取得
  const resources = db
    .select()
    .from(schema.resources)
    .where(eq(schema.resources.projectId, projectId))
    .all();

  // 既存予約取得（confirmedのみ）
  const existingReservations = db
    .select()
    .from(schema.reservations)
    .where(
      and(
        eq(schema.reservations.projectId, projectId),
        eq(schema.reservations.date, date),
        eq(schema.reservations.status, "confirmed"),
      ),
    )
    .all();

  // 制約取得
  const restrictions = db
    .select()
    .from(schema.restrictions)
    .where(eq(schema.restrictions.projectId, projectId))
    .all();

  // スケジュールオーバーライド取得
  const overrides = db
    .select()
    .from(schema.scheduleOverrides)
    .where(eq(schema.scheduleOverrides.date, date))
    .all();

  const dayOfWeek = new Date(date).getDay();
  const availableSlots: AvailableSlot[] = [];

  if (resources.length === 0) {
    // リソースがない場合はプロジェクト営業時間をデフォルトとする
    for (
      let start = defaultStart;
      start + durationMinutes <= defaultEnd;
      start += slotIntervalMinutes
    ) {
      const slotStart = minutesToTime(start);
      const slotEnd = minutesToTime(start + durationMinutes);

      // 既存予約との重複チェック
      const hasConflict = existingReservations.some((r) => {
        const rStart = timeToMinutes(r.startTime);
        const rEnd = timeToMinutes(r.endTime);
        return start < rEnd && start + durationMinutes > rStart;
      });

      if (!hasConflict) {
        // 制約チェック
        const celContext: CelContext = {
          reservation: {
            startHour: parseTime(slotStart).hour,
            startMinute: parseTime(slotStart).minute,
            endHour: parseTime(slotEnd).hour,
            endMinute: parseTime(slotEnd).minute,
            dayOfWeek,
            date,
          },
          currentBookings: existingReservations.length,
        };

        const denied = restrictions.some((r) => {
          if (r.type === "deny") {
            return evaluateCel(r.expression, celContext);
          }
          return false;
        });

        if (!denied) {
          availableSlots.push({
            start: slotStart,
            end: slotEnd,
            resourceId: null,
            resourceName: null,
          });
        }
      }
    }
  } else {
    // 各リソースについて利用可能時間帯を計算
    for (const resource of resources) {
      // スケジュールオーバーライドの確認
      const override = overrides.find((o) => o.resourceId === resource.id);

      let timeRanges: { startMinutes: number; endMinutes: number }[];

      if (override) {
        // オーバーライドが存在する場合
        if (!override.available) {
          // 休み指定 → このリソースはスキップ
          continue;
        }
        // 出勤オーバーライド: オーバーライドの時間帯を使用
        if (override.availableHours) {
          const ranges = parseAvailableHours(override.availableHours);
          timeRanges = ranges.map((r) => ({
            startMinutes: timeToMinutes(r.start),
            endMinutes: timeToMinutes(r.end),
          }));
        } else if (resource.availableHours) {
          // オーバーライドに時間指定がなければリソースのデフォルト
          const ranges = parseAvailableHours(resource.availableHours);
          timeRanges = ranges.map((r) => ({
            startMinutes: timeToMinutes(r.start),
            endMinutes: timeToMinutes(r.end),
          }));
        } else {
          timeRanges = [{ startMinutes: defaultStart, endMinutes: defaultEnd }];
        }
      } else {
        // オーバーライドなし: 通常の曜日チェック
        if (resource.availableDays) {
          const days = JSON.parse(resource.availableDays) as number[];
          if (!days.includes(dayOfWeek)) {
            continue; // この曜日は営業外
          }
        }

        if (resource.availableHours) {
          const ranges = parseAvailableHours(resource.availableHours);
          timeRanges = ranges.map((r) => ({
            startMinutes: timeToMinutes(r.start),
            endMinutes: timeToMinutes(r.end),
          }));
        } else {
          timeRanges = [{ startMinutes: defaultStart, endMinutes: defaultEnd }];
        }
      }

      // リソースグループ名取得
      let groupName: string | undefined;
      if (resource.groupId) {
        const group = db
          .select()
          .from(schema.resourceGroups)
          .where(eq(schema.resourceGroups.id, resource.groupId))
          .get();
        groupName = group?.name;
      }

      const capacity = resource.capacity;

      // 各時間帯範囲についてスロットを生成
      for (const range of timeRanges) {
        for (
          let start = range.startMinutes;
          start + durationMinutes <= range.endMinutes;
          start += slotIntervalMinutes
        ) {
          const slotStart = minutesToTime(start);
          const slotEnd = minutesToTime(start + durationMinutes);

          // このリソースの既存予約との重複数をカウント
          const overlappingCount = existingReservations.filter((r) => {
            if (r.resourceId !== resource.id) return false;
            const rStart = timeToMinutes(r.startTime);
            const rEnd = timeToMinutes(r.endTime);
            return start < rEnd && start + durationMinutes > rStart;
          }).length;

          if (overlappingCount < capacity) {
            const celContext: CelContext = {
              resource: {
                type: resource.type,
                name: resource.name,
                group: groupName,
                capacity,
              },
              reservation: {
                startHour: parseTime(slotStart).hour,
                startMinute: parseTime(slotStart).minute,
                endHour: parseTime(slotEnd).hour,
                endMinute: parseTime(slotEnd).minute,
                dayOfWeek,
                date,
              },
              currentBookings: existingReservations.filter(
                (r) => r.resourceId === resource.id,
              ).length,
            };

            const denied = restrictions.some((r) => {
              if (r.type === "deny") {
                return evaluateCel(r.expression, celContext);
              }
              return false;
            });

            if (!denied) {
              availableSlots.push({
                start: slotStart,
                end: slotEnd,
                resourceId: resource.id,
                resourceName: resource.name,
              });
            }
          }
        }
      }
    }
  }

  return availableSlots;
}
