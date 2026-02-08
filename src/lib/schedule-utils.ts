/**
 * availableHours / availableDays のパース・フォーマット・正規化ユーティリティ
 *
 * CLI 文字列 ⇔ JSON 文字列 ⇔ 型付きオブジェクト の変換を一元管理する。
 */

export interface TimeRange {
  start: string; // "HH:MM"
  end: string; // "HH:MM"
}

// ── CLI 文字列 → JSON 文字列 (DB 保存用) ──

/**
 * CLI の --hours オプション文字列を JSON 文字列に変換する
 * @example "09:00-18:00"                   → '{"start":"09:00","end":"18:00"}'
 * @example "09:00-12:00,13:00-18:00"       → '[{"start":"09:00","end":"12:00"},{"start":"13:00","end":"18:00"}]'
 */
export function parseHoursOption(value: string): string {
  const segments = value.split(",");
  if (segments.length === 1) {
    const [start, end] = segments[0].split("-");
    return JSON.stringify({ start, end });
  }
  const ranges = segments.map((seg) => {
    const [start, end] = seg.split("-");
    return { start, end };
  });
  return JSON.stringify(ranges);
}

/**
 * CLI の --days オプション文字列を JSON 文字列に変換する
 * @example "1,2,3,4,5" → '[1,2,3,4,5]'
 */
export function parseDaysOption(value: string): string {
  return JSON.stringify(value.split(",").map(Number));
}

// ── JSON 文字列 → 型付きオブジェクト (ロジック用) ──

/**
 * availableHours の JSON 文字列を TimeRange[] に正規化する
 * 単一オブジェクト { start, end } も配列 [{ start, end }, ...] も受け付ける
 */
export function parseAvailableHours(json: string): TimeRange[] {
  const parsed = JSON.parse(json);
  if (Array.isArray(parsed)) {
    return parsed as TimeRange[];
  }
  return [parsed as TimeRange];
}

/**
 * availableDays の JSON 文字列を number[] にパースする
 */
export function parseAvailableDays(json: string): number[] {
  return JSON.parse(json) as number[];
}

// ── JSON 文字列 → 表示用文字列 ──

const DAY_NAMES = ["日", "月", "火", "水", "木", "金", "土"] as const;

/**
 * availableHours の JSON 文字列を表示用文字列にフォーマットする
 * @example '{"start":"09:00","end":"18:00"}'  → "09:00-18:00"
 * @example '[{"start":"09:00","end":"12:00"},...]' → "09:00-12:00,13:00-18:00"
 */
export function formatHours(json: string): string {
  const ranges = parseAvailableHours(json);
  return ranges.map((r) => `${r.start}-${r.end}`).join(",");
}

/**
 * availableDays の JSON 文字列を表示用文字列にフォーマットする
 * @example '[1,2,3,4,5]' → "月,火,水,木,金"
 */
export function formatDays(json: string): string {
  const days = parseAvailableDays(json);
  return days.map((d) => DAY_NAMES[d]).join(",");
}
