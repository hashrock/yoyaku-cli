/**
 * プロジェクト設定JSONの型定義
 * `yoyaku project import <file>` で読み込むJSON形式
 */

export interface ProjectConfig {
  /** プロジェクト名 */
  name: string;
  /** プロジェクトの説明 */
  description?: string;
  /** プロジェクトレベルの営業時間 */
  businessHours?: { start: string; end: string };
  /** リソースグループ (グループに属するリソースはここにネストする) */
  resourceGroups?: ResourceGroupConfig[];
  /** グループに属さないリソース */
  resources?: ResourceConfig[];
  /** 制約ルール (CEL式) */
  restrictions?: RestrictionConfig[];
}

export interface ResourceGroupConfig {
  /** グループ名 */
  name: string;
  /** グループの説明 */
  description?: string;
  /** グループに属するリソース */
  resources?: ResourceConfig[];
}

export interface ResourceConfig {
  /** リソース名 */
  name: string;
  /** リソース種類 (staff / seat / room など) */
  type: string;
  /** 営業時間・出勤時間 (単一 or 複数時間帯) */
  availableHours?:
    | { start: string; end: string }
    | { start: string; end: string }[];
  /** 営業日・出勤日 (0=日, 1=月, ..., 6=土) */
  availableDays?: number[];
  /** 同時予約受付数 (デフォルト: 1) */
  capacity?: number;
}

export interface RestrictionConfig {
  /** 制約名 */
  name: string;
  /** CEL式 */
  expression: string;
  /** 制約種別 (allow / deny) */
  type?: "allow" | "deny";
  /** 組み合わせ方法 */
  combineMode?: "and" | "or" | "override";
  /** 優先度 */
  priority?: number;
  /** 適用開始日 (YYYY-MM-DD) */
  validFrom?: string;
  /** 適用終了日 (YYYY-MM-DD) */
  validUntil?: string;
  /** 繰り返し定義 */
  recurrence?: {
    type: string;
    days: number[];
  };
}
