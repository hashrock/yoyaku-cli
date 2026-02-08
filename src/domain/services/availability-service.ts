import type { Project } from "../entities/project.js";
import type { Resource, ResourceGroup } from "../entities/resource.js";
import type { Reservation } from "../entities/reservation.js";
import type { Restriction } from "../entities/restriction.js";
import type { ScheduleOverride } from "../entities/schedule-override.js";
import {
  createDefaultFilters,
  type SlotContext,
  type SlotFilter,
} from "./availability-rules.js";

interface TimeRange {
  start: string;
  end: string;
}

export interface AvailableSlot {
  start: string;
  end: string;
  resourceId: number | null;
  resourceName: string | null;
}

function timeToMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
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

/**
 * リソースの指定日における有効な時間帯を解決する。
 * リソースが当日利用不可なら null を返す。
 */
export function resolveResourceTimeRanges(
  resource: Resource,
  override: ScheduleOverride | undefined,
  date: string,
  defaultRange: MinuteRange,
): MinuteRange[] | null {
  const dayOfWeek = new Date(date).getDay();

  if (override) {
    if (!override.available) {
      return null;
    }
    if (override.availableHours) {
      return parseAvailableHours(override.availableHours).map((r) => ({
        startMinutes: timeToMinutes(r.start),
        endMinutes: timeToMinutes(r.end),
      }));
    }
    if (resource.availableHours) {
      return parseAvailableHours(resource.availableHours).map((r) => ({
        startMinutes: timeToMinutes(r.start),
        endMinutes: timeToMinutes(r.end),
      }));
    }
    return [defaultRange];
  }

  if (resource.availableDays) {
    const days = JSON.parse(resource.availableDays) as number[];
    if (!days.includes(dayOfWeek)) {
      return null;
    }
  }

  if (resource.availableHours) {
    return parseAvailableHours(resource.availableHours).map((r) => ({
      startMinutes: timeToMinutes(r.start),
      endMinutes: timeToMinutes(r.end),
    }));
  }

  return [defaultRange];
}

/**
 * 指定日の予約可能時間帯を計算する（純粋なドメインロジック）
 *
 * filters を渡すことでスロット判定ルールを差し替え・拡張できる。
 * 省略時はデフォルトルール（予約衝突チェック + CEL制限）が使われる。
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
  filters?: SlotFilter[],
): AvailableSlot[] {
  const activeFilters = filters ?? createDefaultFilters();

  let defaultStart = 9 * 60;
  let defaultEnd = 18 * 60;
  if (project?.businessHours) {
    const bh = JSON.parse(project.businessHours) as TimeRange;
    defaultStart = timeToMinutes(bh.start);
    defaultEnd = timeToMinutes(bh.end);
  }
  const defaultRange: MinuteRange = {
    startMinutes: defaultStart,
    endMinutes: defaultEnd,
  };

  const dayOfWeek = new Date(date).getDay();
  const availableSlots: AvailableSlot[] = [];

  if (resources.length === 0) {
    generateSlots(
      [defaultRange],
      durationMinutes,
      slotIntervalMinutes,
      (slotStart, slotEnd, startMin, endMin) => {
        const ctx: SlotContext = {
          slotStart,
          slotEnd,
          slotStartMinutes: startMin,
          slotEndMinutes: endMin,
          durationMinutes,
          date,
          dayOfWeek,
          resource: null,
          groupName: undefined,
          capacity: 1,
          reservations,
          restrictions,
        };

        if (activeFilters.every((f) => f.isAvailable(ctx))) {
          availableSlots.push({
            start: slotStart,
            end: slotEnd,
            resourceId: null,
            resourceName: null,
          });
        }
      },
    );
  } else {
    for (const resource of resources) {
      const override = overrides.find((o) => o.resourceId === resource.id);
      const timeRanges = resolveResourceTimeRanges(
        resource,
        override,
        date,
        defaultRange,
      );
      if (timeRanges === null) {
        continue;
      }

      const groupName = resource.groupId
        ? groups.find((g) => g.id === resource.groupId)?.name
        : undefined;

      generateSlots(
        timeRanges,
        durationMinutes,
        slotIntervalMinutes,
        (slotStart, slotEnd, startMin, endMin) => {
          const ctx: SlotContext = {
            slotStart,
            slotEnd,
            slotStartMinutes: startMin,
            slotEndMinutes: endMin,
            durationMinutes,
            date,
            dayOfWeek,
            resource,
            groupName,
            capacity: resource.capacity,
            reservations,
            restrictions,
          };

          if (activeFilters.every((f) => f.isAvailable(ctx))) {
            availableSlots.push({
              start: slotStart,
              end: slotEnd,
              resourceId: resource.id,
              resourceName: resource.name,
            });
          }
        },
      );
    }
  }

  return availableSlots;
}

/**
 * 時間帯リストからスロット候補を生成し、コールバックに渡す
 */
function generateSlots(
  ranges: MinuteRange[],
  durationMinutes: number,
  slotIntervalMinutes: number,
  onSlot: (
    slotStart: string,
    slotEnd: string,
    startMinutes: number,
    endMinutes: number,
  ) => void,
): void {
  for (const range of ranges) {
    for (
      let start = range.startMinutes;
      start + durationMinutes <= range.endMinutes;
      start += slotIntervalMinutes
    ) {
      const end = start + durationMinutes;
      onSlot(minutesToTime(start), minutesToTime(end), start, end);
    }
  }
}
