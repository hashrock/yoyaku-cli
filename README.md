予約ページ作成サービスを作る。まずはcliコマンド群を作ってデータモデルを固める
yoyaku reserve -p 1 user@gmail.com 11:30 12:30
みたいなコマンドで予約できる

プロジェクト作成
制約の追加
予約可能時間表示
予約入れ
などができる


drizzle orm

概念
restrictionsテーブル　celを入れる
resoursesテーブル
店の営業時間や従業員や席を定義する　出勤日、出勤時間の範囲定義
グループを定義してcelから参照可能にする
グループの組み合わせ、and,or,上書きで制約を構成する
適用期間、繰り返し定義も持つ

ユースケース
美容院予約
レストランテーブル予約


CEL（Common Expression Language）