/**
 * 営業時間の可用性（availability）型定義
 *
 * strategy:
 *   - "simple": 全営業日で同じ時間帯を適用
 *   - "detailed": 曜日ごとに異なる時間帯を設定可能
 */

export interface TimeRange {
  start: string; // "HH:MM"
  end: string; // "HH:MM"
}

export type DayKey =
  | "sunday"
  | "monday"
  | "tuesday"
  | "wednesday"
  | "thursday"
  | "friday"
  | "saturday";

/** 全営業日で同じ時間帯を適用するシンプルモード */
export interface SimpleAvailability {
  strategy: "simple";
  /** 営業時間帯（単一 or 複数） */
  hours: TimeRange | TimeRange[];
  /** 営業日 (0=日, 1=月, ..., 6=土)。省略時は全曜日 */
  days?: number[];
}

/** 曜日ごとに異なる時間帯を設定できる詳細モード */
export interface DetailedAvailability {
  strategy: "detailed";
  /** 曜日別スケジュール。キーがない曜日は休み扱い */
  schedule: Partial<Record<DayKey, TimeRange[]>>;
}

export type Availability = SimpleAvailability | DetailedAvailability;

export const DAY_KEYS: DayKey[] = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
];

/** 曜日番号(0-6)からDayKeyへ変換 */
export function dayNumberToKey(day: number): DayKey {
  return DAY_KEYS[day];
}

/** DayKeyから曜日番号(0-6)へ変換 */
export function dayKeyToNumber(key: DayKey): number {
  return DAY_KEYS.indexOf(key);
}
