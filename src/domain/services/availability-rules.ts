import type { Resource } from "../entities/resource.js";
import type { Reservation } from "../entities/reservation.js";
import type { Restriction } from "../entities/restriction.js";
import { evaluateCel, type CelContext } from "./cel-evaluator.js";

/**
 * スロットフィルタに渡されるコンテキスト
 */
export interface SlotContext {
  slotStart: string;
  slotEnd: string;
  slotStartMinutes: number;
  slotEndMinutes: number;
  durationMinutes: number;
  date: string;
  dayOfWeek: number;
  resource: Resource | null;
  groupName: string | undefined;
  capacity: number;
  reservations: Reservation[];
  restrictions: Restriction[];
}

/**
 * スロットの可否を判定するプラグインルール
 *
 * isAvailable が true を返せばそのスロットは（このルール上は）予約可能。
 * false を返せばブロックされる。
 */
export interface SlotFilter {
  readonly name: string;
  isAvailable(context: SlotContext): boolean;
}

function timeToMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

function parseTime(time: string): { hour: number; minute: number } {
  const [h, m] = time.split(":").map(Number);
  return { hour: h, minute: m };
}

/**
 * 予約衝突ルール: 既存の確定予約との重複をキャパシティに基づいて判定する
 */
export class ReservationConflictFilter implements SlotFilter {
  readonly name = "reservation-conflict";

  isAvailable(ctx: SlotContext): boolean {
    const overlapping = ctx.reservations.filter((r) => {
      if (ctx.resource && r.resourceId !== ctx.resource.id) return false;
      const rStart = timeToMinutes(r.startTime);
      const rEnd = timeToMinutes(r.endTime);
      return ctx.slotStartMinutes < rEnd && ctx.slotEndMinutes > rStart;
    });
    return overlapping.length < ctx.capacity;
  }
}

/**
 * CEL制限ルール: deny タイプの CEL 式を評価し、一致すればスロットをブロックする
 */
export class CelRestrictionFilter implements SlotFilter {
  readonly name = "cel-restriction";

  isAvailable(ctx: SlotContext): boolean {
    const celContext: CelContext = {
      resource: ctx.resource
        ? {
            type: ctx.resource.type,
            name: ctx.resource.name,
            group: ctx.groupName,
            capacity: ctx.capacity,
          }
        : undefined,
      reservation: {
        startHour: parseTime(ctx.slotStart).hour,
        startMinute: parseTime(ctx.slotStart).minute,
        endHour: parseTime(ctx.slotEnd).hour,
        endMinute: parseTime(ctx.slotEnd).minute,
        dayOfWeek: ctx.dayOfWeek,
        date: ctx.date,
      },
      currentBookings: ctx.resource
        ? ctx.reservations.filter((r) => r.resourceId === ctx.resource!.id)
            .length
        : ctx.reservations.length,
    };

    const denied = ctx.restrictions.some((r) => {
      if (r.type === "deny") {
        return evaluateCel(r.expression, celContext);
      }
      return false;
    });

    return !denied;
  }
}

/**
 * デフォルトのフィルタセットを生成する
 */
export function createDefaultFilters(): SlotFilter[] {
  return [new ReservationConflictFilter(), new CelRestrictionFilter()];
}
