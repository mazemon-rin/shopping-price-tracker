# PROJECT_CONTEXT

## Purpose

店舗ごとの商品価格を記録し、商品別の最安値・単価・価格推移を確認する静的Webアプリ。

## Current Status

Maintenance。README記載はVer.0.5.0プレビュー。localStorage、CSV、外部商品・店舗候補検索を使用。

## Current Version

Ver.0.5.0 preview（README基準。公開状態は要確認）

## Stable State

商品・店舗・価格の登録、編集、比較、CSV入出力を中心とする。APIキーは静的公開コードへ保存しない。

## Important Constraints

- 保存データの互換性を壊さない。
- 位置情報・住所は必要時だけ使い、保存仕様を変更しない。
- 外部API情報は参考値として扱う。

## Known Issues

- API、カメラ、位置情報、公開環境の端末差は未確認。

## Recent Work

- 次: 対象機能を指定して、READMEと実装の一致を確認する。

## Next

保存・CSV復元または外部検索を変更する場合は、既存データ互換を先に確認する。

## Verification

- JavaScript構文確認
- ローカルHTTP表示
- 保存、再読み込み、CSV入出力
- 外部API失敗時の表示

## Human Check

公開URL、位置情報、カメラ、外部API、保存データの削除。
