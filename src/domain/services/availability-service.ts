import type { Project } from "../entities/project.js";
import type { Resource, ResourceGroup } from "../entities/resource.js";
import type { Reservation } from "../entities/reservation.js";
import type { Restriction } from "../entities/restriction.js";
import type { ScheduleOverride } from "../entities/schedule-override.js";
import {
  type Availability,
  type TimeRange,
  dayNumberToKey,
} from "../entities/availability.js";
import { evaluateCel, type CelContext } from "./cel-evaluator.js";

export interface AvailableSlot {
  start: string;
  end: string;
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

function parseAvailableHours(json: string): TimeRange[] {
  const parsed = JSON.parse(json);
  if (Array.isArray(parsed)) {
    return parsed as TimeRange[];
  }
  return [parsed as TimeRange];
}

interface MinuteRange {
  startMinutes: number;
  endMinutes: number;
}

function toMinuteRanges(ranges: TimeRange[]): MinuteRange[] {
  return ranges.map((r) => ({
    startMinutes: timeToMinutes(r.start),
    endMinutes: timeToMinutes(r.end),
  }));
}

/**
 * availability JSON から指定曜日の時間帯を取得する。
 * 該当曜日が営業日でなければ null を返す。
 */
function resolveAvailabilityForDay(
  json: string,
  dayOfWeek: number,
): TimeRange[] | null {
  const avail: Availability = JSON.parse(json);

  if (avail.strategy === "simple") {
    if (avail.days && !avail.days.includes(dayOfWeek)) {
      return null;
    }
    if (Array.isArray(avail.hours)) {
      return avail.hours;
    }
    return [avail.hours];
  }

  // strategy === "detailed"
  const dayKey = dayNumberToKey(dayOfWeek);
  const schedule = avail.schedule[dayKey];
  if (!schedule || schedule.length === 0) {
    return null;
  }
  return schedule;
}

/**
 * 指定日の予約可能時間帯を計算する（純粋なドメインロジック）
 */
export function calculateAvailableSlots(
  project: Project | undefined,
  resources: Resource[],
  reservations: Reservation[],
  restrictions: Restriction[],
  overrides: ScheduleOverride[],
  groups: ResourceGroup[],
  date: string,
  durationMinutes: number = 60,
  slotIntervalMinutes: number = 30,
): AvailableSlot[] {
  let defaultStart = 9 * 60;
  let defaultEnd = 18 * 60;
  if (project?.businessHours) {
    const bh = JSON.parse(project.businessHours) as TimeRange;
    defaultStart = timeToMinutes(bh.start);
    defaultEnd = timeToMinutes(bh.end);
  }

  const dayOfWeek = new Date(date).getDay();
  const availableSlots: AvailableSlot[] = [];

  if (resources.length === 0) {
    for (
      let start = defaultStart;
      start + durationMinutes <= defaultEnd;
      start += slotIntervalMinutes
    ) {
      const slotStart = minutesToTime(start);
      const slotEnd = minutesToTime(start + durationMinutes);

      const hasConflict = reservations.some((r) => {
        const rStart = timeToMinutes(r.startTime);
        const rEnd = timeToMinutes(r.endTime);
        return start < rEnd && start + durationMinutes > rStart;
      });

      if (!hasConflict) {
        const celContext: CelContext = {
          reservation: {
            startHour: parseTime(slotStart).hour,
            startMinute: parseTime(slotStart).minute,
            endHour: parseTime(slotEnd).hour,
            endMinute: parseTime(slotEnd).minute,
            dayOfWeek,
            date,
          },
          currentBookings: reservations.length,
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
    for (const resource of resources) {
      const override = overrides.find((o) => o.resourceId === resource.id);

      let timeRanges: MinuteRange[];

      if (override) {
        if (!override.available) {
          continue;
        }
        if (override.availableHours) {
          timeRanges = toMinuteRanges(
            parseAvailableHours(override.availableHours),
          );
        } else if (resource.availability) {
          const resolved = resolveAvailabilityForDay(
            resource.availability,
            dayOfWeek,
          );
          if (!resolved) continue;
          timeRanges = toMinuteRanges(resolved);
        } else {
          timeRanges = [{ startMinutes: defaultStart, endMinutes: defaultEnd }];
        }
      } else {
        if (resource.availability) {
          const resolved = resolveAvailabilityForDay(
            resource.availability,
            dayOfWeek,
          );
          if (!resolved) continue;
          timeRanges = toMinuteRanges(resolved);
        } else {
          timeRanges = [{ startMinutes: defaultStart, endMinutes: defaultEnd }];
        }
      }

      const groupName = resource.groupId
        ? groups.find((g) => g.id === resource.groupId)?.name
        : undefined;

      const capacity = resource.capacity;

      for (const range of timeRanges) {
        for (
          let start = range.startMinutes;
          start + durationMinutes <= range.endMinutes;
          start += slotIntervalMinutes
        ) {
          const slotStart = minutesToTime(start);
          const slotEnd = minutesToTime(start + durationMinutes);

          const overlappingCount = reservations.filter((r) => {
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
              currentBookings: reservations.filter(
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
