import { eq, and } from "drizzle-orm";
import type { BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import * as schema from "../db/schema.js";
import { evaluateCel, type CelContext } from "./cel.js";

interface TimeSlot {
  start: string; // "HH:MM"
  end: string; // "HH:MM"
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
 * 指定日の予約可能時間帯を取得する
 */
export function getAvailableSlots(
  db: BetterSQLite3Database<typeof schema>,
  projectId: number,
  date: string,
  durationMinutes: number = 60,
  slotIntervalMinutes: number = 30,
): AvailableSlot[] {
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

  const dayOfWeek = new Date(date).getDay();
  const availableSlots: AvailableSlot[] = [];

  if (resources.length === 0) {
    // リソースがない場合はプロジェクト全体で9:00-18:00をデフォルトとする
    const defaultStart = 9 * 60;
    const defaultEnd = 18 * 60;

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
      let startMinutes = 9 * 60; // デフォルト
      let endMinutes = 18 * 60;

      if (resource.availableHours) {
        const hours = JSON.parse(resource.availableHours) as {
          start: string;
          end: string;
        };
        startMinutes = timeToMinutes(hours.start);
        endMinutes = timeToMinutes(hours.end);
      }

      if (resource.availableDays) {
        const days = JSON.parse(resource.availableDays) as number[];
        if (!days.includes(dayOfWeek)) {
          continue; // この曜日は営業外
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

      for (
        let start = startMinutes;
        start + durationMinutes <= endMinutes;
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

  return availableSlots;
}
