# yoyaku-cli

予約ページ作成のためのCLIツール。美容院やレストランなどの予約管理に使えます。

CLIコマンド群でデータモデルを固め、予約ページサービスの基盤を構築します。

## 特徴

- **プロジェクト管理** - 店舗ごとに予約ページを作成（営業時間の設定可）
- **JSONインポート** - JSON定義ファイルからプロジェクト設定を一括インポート
- **リソース管理** - 従業員・席・部屋などの予約対象を定義（営業時間・出勤日・定員の設定可）
- **複数時間帯** - 休憩時間を挟んだ複数の営業時間帯に対応（例: 9:00-12:00, 13:00-18:00）
- **リソースグループ** - リソースをグルーピングしCEL式から参照可能に
- **CEL制約** - Common Expression Language による柔軟な予約制約の定義
- **シフト管理** - 日付指定でリソースの出勤・休みをオーバーライド
- **空き時間計算** - リソースの稼働状況・既存予約・制約・定員を考慮して予約可能枠を自動計算
- **同時予約受付** - リソースの定員（capacity）に基づいた同時予約の管理
- **仮予約** - 仮予約として登録し、承認・拒否のワークフローに対応
- **予約・重複検出** - 予約の登録と定員を考慮した重複予約の検出

## 技術スタック

| 技術 | 用途 |
|------|------|
| TypeScript | 言語 |
| Commander.js | CLIフレームワーク |
| SQLite (better-sqlite3) | データベース |
| Drizzle ORM | ORM / スキーマ管理 |
| CEL (cel-js) | 制約式の評価 |
| Vitest | テスト |

## インストール

```bash
npm install
npm run build
```

## クイックスタート

```bash
# 1. プロジェクトを作成（営業時間付き）
yoyaku project create "ヘアサロンABC" -d "渋谷店" --hours 09:00-20:00

# 2. スタッフ（リソース）を登録
yoyaku resource add -p 1 "田中" -t staff --hours 09:00-18:00 --days 1,2,3,4,5
yoyaku resource add -p 1 "佐藤" -t staff --hours 10:00-19:00 --days 1,2,3,4,5,6

# 3. 予約可能な時間帯を確認
yoyaku available -p 1

# 4. 予約を入れる
yoyaku reserve -p 1 user@gmail.com 11:30 12:30 -r 1

# 5. 仮予約を入れて承認する
yoyaku reserve -p 1 guest@example.com 14:00 15:00 -r 1 --pending
yoyaku approve 2
```

### JSONからの一括インポート

```bash
# サンプルの美容院設定をインポート
yoyaku project import examples/hair-salon.json
```

## コマンド一覧

| コマンド | 説明 |
|---------|------|
| `yoyaku project create <名前>` | プロジェクト作成 |
| `yoyaku project list` | プロジェクト一覧 |
| `yoyaku project show <ID>` | プロジェクト詳細 |
| `yoyaku project import <ファイル>` | JSONからインポート |
| `yoyaku resource add -p <ID> <名前> -t <種類>` | リソース追加 |
| `yoyaku resource list -p <ID>` | リソース一覧 |
| `yoyaku group create -p <ID> <名前>` | グループ作成 |
| `yoyaku group list -p <ID>` | グループ一覧 |
| `yoyaku restriction add -p <ID> <名前> -e <CEL式>` | 制約追加 |
| `yoyaku restriction list -p <ID>` | 制約一覧 |
| `yoyaku restriction remove <ID>` | 制約削除 |
| `yoyaku schedule add -r <ID> <日付>` | スケジュールオーバーライド追加 |
| `yoyaku schedule list -r <ID>` | スケジュールオーバーライド一覧 |
| `yoyaku schedule remove <ID>` | スケジュールオーバーライド削除 |
| `yoyaku reserve -p <ID> <メール> <開始> <終了>` | 予約登録 |
| `yoyaku reservations -p <ID>` | 予約一覧 |
| `yoyaku available -p <ID>` | 予約可能枠表示 |
| `yoyaku approve <ID>` | 仮予約を承認 |
| `yoyaku reject <ID>` | 仮予約を拒否 |

詳しい使い方は [docs/usage.md](docs/usage.md) を参照してください。

## データ保存

- **データベース:** SQLite
- **保存先:** `~/.yoyaku/yoyaku.db`
- **ORM:** Drizzle ORM

データモデルの詳細は [docs/DB.md](docs/DB.md) を参照してください。

## ユースケース

- 美容院・ヘアサロンの予約管理
- レストランのテーブル予約
- 会議室の予約管理
- クリニック・医院の診察予約
- コワーキングスペースの席・ブース予約

## 開発

```bash
# 開発モードで実行
npm run dev -- project list

# テスト
npm test

# ビルド
npm run build

# Drizzle マイグレーション生成
npm run db:generate
```
