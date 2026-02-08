# データベース設計

## 概要

yoyaku-cli は SQLite をデータベースとして使用し、Drizzle ORM でスキーマを管理しています。

- **データベースファイル:** `~/.yoyaku/yoyaku.db`
- **ドライバ:** better-sqlite3
- **ORM:** Drizzle ORM
- **WALモード:** 有効（書き込み並行性の向上）
- **外部キー制約:** 有効

## テーブル一覧

```
projects ─┬─ resource_groups ── resources ── schedule_overrides
           ├─ resources
           ├─ restrictions
           └─ reservations
```

すべてのテーブルは `project_id` で紐づけられ、プロジェクト単位でデータを管理します。

---

## projects（プロジェクト）

予約ページの単位。店舗ごとに1つ作成します。

| カラム | 型 | 制約 | 説明 |
|--------|------|------|------|
| id | INTEGER | PRIMARY KEY, AUTOINCREMENT | |
| name | TEXT | NOT NULL | プロジェクト名 |
| description | TEXT | | 説明 |
| business_hours | TEXT | | 営業時間（JSON） |
| created_at | TEXT | NOT NULL | 作成日時（ISO 8601） |

### business_hours の形式

プロジェクトレベルのデフォルト営業時間を指定します。リソースに個別の `available_hours` が未設定の場合、この値が使用されます。

```json
{ "start": "09:00", "end": "20:00" }
```

**保存例:**

```json
{
  "id": 1,
  "name": "ヘアサロンABC",
  "description": "渋谷店",
  "business_hours": "{\"start\":\"09:00\",\"end\":\"20:00\"}",
  "created_at": "2026-02-08T10:00:00.000Z"
}
```

---

## resource_groups（リソースグループ）

リソースをグルーピングし、CEL式から参照可能にします。

| カラム | 型 | 制約 | 説明 |
|--------|------|------|------|
| id | INTEGER | PRIMARY KEY, AUTOINCREMENT | |
| project_id | INTEGER | NOT NULL, FK → projects.id | 所属プロジェクト |
| name | TEXT | NOT NULL | グループ名 |
| description | TEXT | | 説明 |

**保存例:**

```json
{
  "id": 1,
  "project_id": 1,
  "name": "スタイリスト",
  "description": "カット担当"
}
```

---

## resources（リソース）

従業員・席・部屋など、予約対象となるものを定義します。

| カラム | 型 | 制約 | 説明 |
|--------|------|------|------|
| id | INTEGER | PRIMARY KEY, AUTOINCREMENT | |
| project_id | INTEGER | NOT NULL, FK → projects.id | 所属プロジェクト |
| group_id | INTEGER | FK → resource_groups.id | 所属グループ（任意） |
| name | TEXT | NOT NULL | リソース名 |
| type | TEXT | NOT NULL | 種別（`"staff"`, `"seat"`, `"room"` など） |
| available_hours | TEXT | | 営業時間（JSON） |
| available_days | TEXT | | 営業日（JSON） |
| capacity | INTEGER | NOT NULL, DEFAULT `1` | 同時予約受付数 |
| created_at | TEXT | NOT NULL | 作成日時（ISO 8601） |

### available_hours の形式

営業時間・出勤時間の範囲を `HH:MM` 形式で指定します。単一の時間帯または複数の時間帯（休憩時間を挟む場合）をサポートします。

**単一の時間帯:**

```json
{ "start": "09:00", "end": "18:00" }
```

**複数の時間帯（配列）:**

```json
[
  { "start": "09:00", "end": "12:00" },
  { "start": "13:00", "end": "18:00" }
]
```

### available_days の形式

営業日・出勤日を曜日の数値配列で指定します。`0` = 日曜日、`6` = 土曜日です。

```json
[1, 2, 3, 4, 5]
```

上記は月曜〜金曜を表します。

### capacity

同時に受け付けられる予約数です。デフォルトは `1` です。例えば `capacity: 3` の場合、同じ時間帯に3件まで予約を受け付けます。

### 保存例

```json
{
  "id": 1,
  "project_id": 1,
  "group_id": 1,
  "name": "田中太郎",
  "type": "staff",
  "available_hours": "{\"start\":\"09:00\",\"end\":\"18:00\"}",
  "available_days": "[1,2,3,4,5]",
  "capacity": 1,
  "created_at": "2026-02-08T10:00:00.000Z"
}
```

**複数時間帯の保存例:**

```json
{
  "id": 2,
  "project_id": 1,
  "group_id": null,
  "name": "テーブルA",
  "type": "seat",
  "available_hours": "[{\"start\":\"11:00\",\"end\":\"14:00\"},{\"start\":\"17:00\",\"end\":\"22:00\"}]",
  "available_days": "[1,2,3,4,5,6]",
  "capacity": 3,
  "created_at": "2026-02-08T10:00:00.000Z"
}
```

> `available_hours` と `available_days` は TEXT カラムに JSON 文字列として格納されます。

---

## schedule_overrides（スケジュールオーバーライド）

日付指定でリソースの出勤/休みを上書きします。通常の `available_hours` / `available_days` のデフォルトスケジュールとは別に、特定日の変更を管理します。

| カラム | 型 | 制約 | 説明 |
|--------|------|------|------|
| id | INTEGER | PRIMARY KEY, AUTOINCREMENT | |
| resource_id | INTEGER | NOT NULL, FK → resources.id | 対象リソース |
| date | TEXT | NOT NULL | 対象日（`YYYY-MM-DD`） |
| available | INTEGER (BOOLEAN) | NOT NULL | `1`=出勤, `0`=休み |
| available_hours | TEXT | | オーバーライド時の時間帯（JSON） |
| created_at | TEXT | NOT NULL | 作成日時（ISO 8601） |

### available_hours の形式

リソースの `available_hours` と同じ形式です。`null` の場合はリソースのデフォルト時間が使用されます。

**保存例:**

```json
{
  "id": 1,
  "resource_id": 1,
  "date": "2026-02-15",
  "available": 1,
  "available_hours": "{\"start\":\"13:00\",\"end\":\"20:00\"}",
  "created_at": "2026-02-08T10:00:00.000Z"
}
```

**休み指定の例:**

```json
{
  "id": 2,
  "resource_id": 1,
  "date": "2026-02-22",
  "available": 0,
  "available_hours": null,
  "created_at": "2026-02-08T10:00:00.000Z"
}
```

---

## restrictions（制約）

CEL（Common Expression Language）式で予約の制約を定義します。

| カラム | 型 | 制約 | 説明 |
|--------|------|------|------|
| id | INTEGER | PRIMARY KEY, AUTOINCREMENT | |
| project_id | INTEGER | NOT NULL, FK → projects.id | 所属プロジェクト |
| name | TEXT | NOT NULL | 制約名 |
| expression | TEXT | NOT NULL | CEL式 |
| type | TEXT | NOT NULL, DEFAULT `"deny"` | `"allow"` または `"deny"` |
| combine_mode | TEXT | NOT NULL, DEFAULT `"and"` | `"and"`, `"or"`, `"override"` |
| priority | INTEGER | NOT NULL, DEFAULT `0` | 優先度（override時に使用） |
| valid_from | TEXT | | 適用開始日（`YYYY-MM-DD`） |
| valid_until | TEXT | | 適用終了日（`YYYY-MM-DD`） |
| recurrence | TEXT | | 繰り返し定義（JSON） |
| created_at | TEXT | NOT NULL | 作成日時（ISO 8601） |

### type の値

| 値 | 説明 |
|-----|------|
| `"deny"` | CEL式が `true` のとき、その時間帯の予約を**拒否** |
| `"allow"` | CEL式が `true` のとき、その時間帯の予約を**許可** |

### combine_mode の値

| 値 | 説明 |
|-----|------|
| `"and"` | 他の制約とANDで結合 |
| `"or"` | 他の制約とORで結合 |
| `"override"` | priority に基づいて上書き |

### recurrence の形式

繰り返し定義を JSON で指定します。

```json
{ "type": "weekly", "days": [1, 2, 3, 4, 5] }
```

### CEL式で使える変数

| 変数 | 型 | 説明 |
|------|-----|------|
| `reservation.startHour` | number | 開始時（0-23） |
| `reservation.startMinute` | number | 開始分（0-59） |
| `reservation.endHour` | number | 終了時（0-23） |
| `reservation.endMinute` | number | 終了分（0-59） |
| `reservation.dayOfWeek` | number | 曜日（0=日, 6=土） |
| `reservation.date` | string | 日付（`YYYY-MM-DD`） |
| `resource.type` | string | リソース種別 |
| `resource.name` | string | リソース名 |
| `resource.group` | string | 所属グループ名 |
| `resource.capacity` | number | リソースの定員 |
| `currentBookings` | number | 既存予約数 |

### 保存例

```json
{
  "id": 1,
  "project_id": 1,
  "name": "週末制限",
  "expression": "reservation.dayOfWeek == 0 || reservation.dayOfWeek == 6",
  "type": "deny",
  "combine_mode": "and",
  "priority": 0,
  "valid_from": null,
  "valid_until": null,
  "recurrence": null,
  "created_at": "2026-02-08T10:00:00.000Z"
}
```

---

## reservations（予約）

| カラム | 型 | 制約 | 説明 |
|--------|------|------|------|
| id | INTEGER | PRIMARY KEY, AUTOINCREMENT | |
| project_id | INTEGER | NOT NULL, FK → projects.id | 所属プロジェクト |
| resource_id | INTEGER | FK → resources.id | 対象リソース（任意） |
| email | TEXT | NOT NULL | 予約者のメールアドレス |
| start_time | TEXT | NOT NULL | 開始時刻（`HH:MM`） |
| end_time | TEXT | NOT NULL | 終了時刻（`HH:MM`） |
| date | TEXT | NOT NULL | 予約日（`YYYY-MM-DD`） |
| status | TEXT | NOT NULL, DEFAULT `"confirmed"` | 予約状態 |
| created_at | TEXT | NOT NULL | 作成日時（ISO 8601） |

### status の値

| 値 | 説明 |
|-----|------|
| `"confirmed"` | 確定済み |
| `"pending"` | 仮予約（承認待ち） |
| `"rejected"` | 拒否済み |

仮予約（`pending`）は空き枠計算に影響しません。`approve` で承認すると `confirmed` に変更され、`reject` で拒否すると `rejected` に変更されます。

### 時刻・日付の形式

| フィールド | 形式 | 例 |
|-----------|------|-----|
| start_time / end_time | `HH:MM`（24時間表記） | `"11:30"`, `"14:00"` |
| date | `YYYY-MM-DD` | `"2026-02-09"` |
| created_at | ISO 8601 | `"2026-02-08T10:00:00.000Z"` |

### 保存例

```json
{
  "id": 1,
  "project_id": 1,
  "resource_id": 1,
  "email": "user@gmail.com",
  "start_time": "11:30",
  "end_time": "12:30",
  "date": "2026-02-09",
  "status": "confirmed",
  "created_at": "2026-02-08T10:00:00.000Z"
}
```

**仮予約の保存例:**

```json
{
  "id": 2,
  "project_id": 1,
  "resource_id": 1,
  "email": "guest@example.com",
  "start_time": "14:00",
  "end_time": "15:00",
  "date": "2026-02-09",
  "status": "pending",
  "created_at": "2026-02-08T10:30:00.000Z"
}
```

---

## ER図

```
projects
  |
  ├── 1:N ── resource_groups
  |              |
  |              └── 1:N ── resources (group_id)
  |                            |
  |                            └── 1:N ── schedule_overrides (resource_id)
  |
  ├── 1:N ── resources (project_id)
  |
  ├── 1:N ── restrictions
  |
  └── 1:N ── reservations
                 |
                 └── N:1 ── resources (resource_id)
```

## スキーマ定義

スキーマは `src/db/schema.ts` で Drizzle ORM を使って定義されています。
テーブルの初期化（`CREATE TABLE IF NOT EXISTS`）は `src/db/index.ts` の `initializeDb()` で行われます。
