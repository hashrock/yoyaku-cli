import { evaluate } from "cel-js";

export interface CelContext {
  resource?: {
    type: string;
    name: string;
    group?: string;
    capacity?: number;
  };
  reservation?: {
    startHour: number;
    startMinute: number;
    endHour: number;
    endMinute: number;
    dayOfWeek: number;
    date: string;
  };
  currentBookings?: number;
}

export function evaluateCel(
  expression: string,
  context: CelContext,
): boolean {
  try {
    const result = evaluate(expression, context as Record<string, unknown>);
    return Boolean(result);
  } catch {
    console.error(`CEL expression evaluation failed: ${expression}`);
    return false;
  }
}
