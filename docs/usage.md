# yoyaku-cli 使い方ガイド

予約ページ作成のためのCLIツール。美容院やレストランなどの予約管理に使えます。

## インストール

```bash
npm install
npm run build
```

## クイックスタート: 美容院予約の例

```bash
# 1. プロジェクトを作成
yoyaku project create "ヘアサロンABC" -d "渋谷店"

# 2. スタッフ（リソース）を登録
yoyaku resource add -p 1 "田中" -t staff --hours 09:00-18:00 --days 1,2,3,4,5
yoyaku resource add -p 1 "佐藤" -t staff --hours 10:00-19:00 --days 1,2,3,4,5,6

# 3. 予約可能な時間帯を確認
yoyaku available -p 1 -d 2026-02-09

# 4. 予約を入れる
yoyaku reserve -p 1 user@gmail.com 11:30 12:30 -d 2026-02-09 -r 1
```

## コマンドリファレンス

### project - プロジェクト管理

プロジェクトは予約ページの単位です。店舗ごとに1つ作成します。

```bash
# 作成
yoyaku project create <名前> [-d <説明>]

# 一覧
yoyaku project list

# 詳細表示
yoyaku project show <ID>
```

**例:**

```bash
yoyaku project create "レストランXYZ" -d "新宿本店"
yoyaku project list
yoyaku project show 1
```

---

### resource - リソース管理

リソースは従業員、席、部屋など予約対象となるものを定義します。
営業時間や出勤日を設定できます。

```bash
# 追加
yoyaku resource add -p <プロジェクトID> <名前> -t <種類> [オプション]

# 一覧
yoyaku resource list -p <プロジェクトID>
```

**オプション:**

| オプション | 説明 | 例 |
|-----------|------|-----|
| `-p, --project <id>` | プロジェクトID（必須） | `-p 1` |
| `-t, --type <type>` | 種類（必須） | `-t staff`, `-t seat`, `-t room` |
| `--hours <range>` | 営業時間 | `--hours 09:00-18:00` |
| `--days <days>` | 営業日（0=日〜6=土） | `--days 1,2,3,4,5` |
| `-g, --group <id>` | 所属グループID | `-g 1` |

**例:**

```bash
# 平日9-18時勤務のスタッフ
yoyaku resource add -p 1 "田中太郎" -t staff --hours 09:00-18:00 --days 1,2,3,4,5

# 全日営業のテーブル席
yoyaku resource add -p 1 "テーブルA" -t seat --hours 11:00-22:00 --days 0,1,2,3,4,5,6

# 会議室
yoyaku resource add -p 1 "会議室101" -t room --hours 08:00-20:00 --days 1,2,3,4,5
```

---

### group - リソースグループ管理

リソースをグループにまとめて、CEL式から参照できるようにします。

```bash
# 作成
yoyaku group create -p <プロジェクトID> <グループ名> [-d <説明>]

# 一覧
yoyaku group list -p <プロジェクトID>
```

**例:**

```bash
# スタイリストグループを作成
yoyaku group create -p 1 "スタイリスト" -d "カット担当"

# グループに所属するリソースを追加
yoyaku resource add -p 1 "田中" -t staff -g 1 --hours 09:00-18:00 --days 1,2,3,4,5
```

---

### restriction - 制約管理

CEL (Common Expression Language) 式を使って予約の制約を定義します。

```bash
# 追加
yoyaku restriction add -p <プロジェクトID> <制約名> -e <CEL式> [オプション]

# 一覧
yoyaku restriction list -p <プロジェクトID>

# 削除
yoyaku restriction remove <ID>
```

**オプション:**

| オプション | 説明 | デフォルト |
|-----------|------|-----------|
| `-p, --project <id>` | プロジェクトID（必須） | - |
| `-e, --expression <cel>` | CEL式（必須） | - |
| `-t, --type <type>` | 種別（allow/deny） | `deny` |
| `-c, --combine <mode>` | 組み合わせ（and/or/override） | `and` |
| `--priority <n>` | 優先度 | `0` |
| `--from <date>` | 適用開始日 | - |
| `--until <date>` | 適用終了日 | - |
| `--recurrence <json>` | 繰り返し定義 | - |

**CEL式で使える変数:**

| 変数 | 型 | 説明 |
|------|-----|------|
| `reservation.startHour` | number | 開始時 (0-23) |
| `reservation.startMinute` | number | 開始分 (0-59) |
| `reservation.endHour` | number | 終了時 (0-23) |
| `reservation.endMinute` | number | 終了分 (0-59) |
| `reservation.dayOfWeek` | number | 曜日 (0=日, 1=月, ..., 6=土) |
| `reservation.date` | string | 日付 (YYYY-MM-DD) |
| `resource.type` | string | リソース種類 |
| `resource.name` | string | リソース名 |
| `resource.group` | string | グループ名 |
| `currentBookings` | number | 既存予約数 |

**例:**

```bash
# 週末の予約を禁止
yoyaku restriction add -p 1 "週末制限" \
  -e "reservation.dayOfWeek == 0 || reservation.dayOfWeek == 6"

# 朝9時前の予約を禁止
yoyaku restriction add -p 1 "早朝制限" \
  -e "reservation.startHour < 9"

# 1日の予約上限を10件に制限
yoyaku restriction add -p 1 "予約上限" \
  -e "currentBookings >= 10"

# 特定リソースタイプのみ昼休みを制限
yoyaku restriction add -p 1 "スタッフ昼休み" \
  -e 'resource.type == "staff" && reservation.startHour == 12'

# 期間限定の制約（年末年始休業）
yoyaku restriction add -p 1 "年末年始" \
  -e "true" --from 2026-12-29 --until 2027-01-03
```

---

### reserve - 予約

```bash
yoyaku reserve -p <プロジェクトID> <メール> <開始時刻> <終了時刻> [オプション]
```

**オプション:**

| オプション | 説明 | デフォルト |
|-----------|------|-----------|
| `-p, --project <id>` | プロジェクトID（必須） | - |
| `-d, --date <date>` | 予約日 (YYYY-MM-DD) | 今日 |
| `-r, --resource <id>` | リソースID | - |

**例:**

```bash
# 基本的な予約
yoyaku reserve -p 1 user@gmail.com 11:30 12:30

# 日付とリソースを指定
yoyaku reserve -p 1 customer@example.com 14:00 15:00 -d 2026-02-10 -r 2
```

---

### reservations - 予約一覧

```bash
yoyaku reservations -p <プロジェクトID> [-d <日付>]
```

**例:**

```bash
# 全予約を表示
yoyaku reservations -p 1

# 特定の日の予約を表示
yoyaku reservations -p 1 -d 2026-02-09
```

---

### available - 予約可能時間帯の表示

```bash
yoyaku available -p <プロジェクトID> [オプション]
```

**オプション:**

| オプション | 説明 | デフォルト |
|-----------|------|-----------|
| `-p, --project <id>` | プロジェクトID（必須） | - |
| `-d, --date <date>` | 日付 (YYYY-MM-DD) | 今日 |
| `--duration <minutes>` | 予約の長さ（分） | `60` |
| `--interval <minutes>` | 表示間隔（分） | `30` |

**例:**

```bash
# 今日の空き時間を表示
yoyaku available -p 1

# 特定日の空き時間（30分枠）
yoyaku available -p 1 -d 2026-02-10 --duration 30 --interval 15
```

---

## ユースケース

### 美容院予約

```bash
# セットアップ
yoyaku project create "ヘアサロンABC"
yoyaku group create -p 1 "スタイリスト"
yoyaku group create -p 1 "アシスタント"
yoyaku resource add -p 1 "山田" -t staff -g 1 --hours 09:00-19:00 --days 1,2,3,4,5,6
yoyaku resource add -p 1 "鈴木" -t staff -g 1 --hours 10:00-20:00 --days 2,3,4,5,6
yoyaku resource add -p 1 "高橋" -t staff -g 2 --hours 09:00-18:00 --days 1,2,3,4,5

# 昼休み制限
yoyaku restriction add -p 1 "昼休み" -e "reservation.startHour == 13 && reservation.startMinute == 0"

# 予約フロー
yoyaku available -p 1 -d 2026-02-09
yoyaku reserve -p 1 tanaka@example.com 10:00 11:00 -d 2026-02-09 -r 1
yoyaku reservations -p 1 -d 2026-02-09
```

### レストランテーブル予約

```bash
# セットアップ
yoyaku project create "レストランXYZ"
yoyaku resource add -p 1 "テーブル1（2名席）" -t seat --hours 11:00-22:00 --days 1,2,3,4,5,6
yoyaku resource add -p 1 "テーブル2（4名席）" -t seat --hours 11:00-22:00 --days 1,2,3,4,5,6
yoyaku resource add -p 1 "テーブル3（6名席）" -t seat --hours 11:00-22:00 --days 0,1,2,3,4,5,6
yoyaku resource add -p 1 "個室" -t room --hours 17:00-22:00 --days 4,5,6

# ランチ・ディナーの制約
yoyaku restriction add -p 1 "アイドルタイム" \
  -e "reservation.startHour >= 15 && reservation.startHour < 17"

# 予約
yoyaku available -p 1 -d 2026-02-14 --duration 120 --interval 30
yoyaku reserve -p 1 yamada@example.com 18:00 20:00 -d 2026-02-14 -r 4
```

## データの保存先

データはSQLiteデータベースとして `~/.yoyaku/yoyaku.db` に保存されます。

## 開発

```bash
# 開発モードで実行
npm run dev -- project list

# テスト
npm test

# ビルド
npm run build
```
