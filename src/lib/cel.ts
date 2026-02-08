import { evaluate } from "cel-js";

export interface CelContext {
  /** 予約のリソース情報 */
  resource?: {
    type: string;
    name: string;
    group?: string;
    capacity?: number;
  };
  /** 予約時間情報 */
  reservation?: {
    startHour: number;
    startMinute: number;
    endHour: number;
    endMinute: number;
    dayOfWeek: number; // 0=日, 1=月, ..., 6=土
    date: string;
  };
  /** 既存予約数 */
  currentBookings?: number;
}

/**
 * CEL式を評価して真偽値を返す
 */
export function evaluateCel(
  expression: string,
  context: CelContext,
): boolean {
  try {
    const result = evaluate(expression, context as Record<string, unknown>);
    return Boolean(result);
  } catch {
    // CEL式の評価に失敗した場合は制約を無効にする（安全側に倒す）
    console.error(`CEL expression evaluation failed: ${expression}`);
    return false;
  }
}
