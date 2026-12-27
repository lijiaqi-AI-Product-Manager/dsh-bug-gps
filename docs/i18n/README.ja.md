![BugGPS · Record the bug. Verify the fix. · 录下问题，按原预期复核修复。](../media/buggps-hero.webp)

[![GitHub release](https://img.shields.io/github/v/release/lijiaqi-AI-Product-Manager/dsh-bug-gps?color=24bfa5)](https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/releases/latest) [![npm version](https://img.shields.io/npm/v/dsh-bug-gps?logo=npm&color=24bfa5)](https://www.npmjs.com/package/dsh-bug-gps) [![CI](https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/actions/workflows/test.yml/badge.svg?event=pull_request)](https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/actions/workflows/test.yml) [![CLI Node 20 or newer](https://img.shields.io/badge/CLI_Node-%E2%89%A520-43853d?logo=node.js)](https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/blob/main/docs/installation.md) [![DSH host matrix](https://img.shields.io/badge/DSH-2_tested_hosts-0d9488)](https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/blob/main/docs/host-compatibility.md) [![MIT license](https://img.shields.io/github/license/lijiaqi-AI-Product-Manager/dsh-bug-gps?color=3b82f6)](https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/blob/main/LICENSE)

[安装 / Install](../installation.md) · [演示 / Demo](../media/buggps-demo.gif) · [レポートの例](../media/verification.en.html)

# BugGPS · dsh-bug-gps

[简体中文](../../README.md) · [English](README.en.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · [Español](README.es.md) · [Português (Brasil)](README.pt-BR.md)

**問題を記録し、元の期待どおりに修正されたか確かめる。**

BugGPS はコマンドラインでも DeepSeek Harness でも使えます。ブラウザーの操作と期待する結果を記録し、修正後のコードと元のコードを別々に実行して確かめます。

## 付属サンプルを試す

Node.js 20 以上、Git、Edge または Chrome を用意して、空のフォルダーで実行します。CLI 単体なら DSH は不要です。

```sh
npm install --ignore-scripts https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/releases/download/v2.1.0/dsh-bug-gps-2.1.0.tgz
npx --no-install buggps demo cart --run --lang en
npx --no-install buggps status --repo cart --id coupon --require-verified
```

合計が 18 ドルになるはずのところ、17 ドルになる例です。新しい Git リポジトリに用意した修正を適用し、元のコードでも問題を再現します。`cart/.buggps/reports/coupon.html` をオフラインで開けます。`cart` がある場合は別の名前を使ってください。

[レポートの例 (HTML)](https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/raw/refs/heads/main/docs/media/verification.en.html) · [PNG](../media/verification.en.png) · [MP4](../media/buggps-demo.mp4) · [JSON](../media/demo-run.json)

![BugGPS](../media/buggps-demo.gif)

デモは付属の不具合入りサンプルをスクリプトで操作し、用意した変更を適用しています。画面とツールの出力は実行結果ですが、キーフレームを編集しているため動画の長さは処理時間を表しません。結果カード、カーソル、字幕は演出用の重ね表示です。

`inspect` はアプリを起動せず入力を確認します。`report` は実行履歴を表示します。`status --require-verified` は現在のコードも確認し、証拠が足りなければエラーを返します。

```sh
npx --no-install buggps doctor --standalone --repo cart
npx --no-install buggps inspect --repo cart --case cart/coupon.json
npx --no-install buggps report --repo cart --id coupon --out report.html --lang en
```

**2.1** · Enter またはスペースで対象を選び、期待値の編集は直近 10 回まで取り消せます。端末やレポートで要確認の項目を絞り込めます。2.0 のロックは同じ評価器を使用します。

`npx --no-install buggps status --repo cart --attention --lang en`

**1.x → 2.1.0** · `buggps.oracle/v12`

以前の記録は残し、元のコードで失敗を再現し、新しい ID で条件を固定し直してください。 更新後は古いブラウザー記録を取り直してください。固定時に記録したテキスト、入力値、表示状態を確認します。埋め込みフレームや別タブの操作は未完了の記録になります。

## DSH に読み込む

Windows では実際の DSH をヘッドレスで起動し、モデルの応答をスクリプトで与えて検証しました。 [DSH 0.2.1-rc.5 / 0.3.0-rc.4](../host-compatibility.md) · [2.1.0](https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/releases/tag/v2.1.0) · [CLI / DSH](../installation.md)

`dsh plugin` で読み込む場合は、PATH 上の **pnpm ≥10** も必要です。

```sh
dsh plugin --profile PROFILE add "/absolute/path/dsh-bug-gps-2.1.0.tgz"
dsh --profile PROFILE --dump-config
```

`PROFILE` は実際に使っているプロファイル、パスはダウンロードしたアーカイブの絶対パスに置き換えてください。対応する DSH を再起動し、対象プロジェクトで `buggps_status` を呼び出します。設定への登録だけではツールの読み込み成功を確認できません。

デスクトップ版と CLI は別のプロファイルを使う場合があります。`web` へのインストールだけでデスクトップ版への導入完了とはいえません。内蔵 DSH のバージョンと実際のプロファイルを確認してから、アプリのプラグイン管理を使ってください。公式 rc.5 CLI の動作は確認済みですが、デスクトップへの導入経路は個別の受け入れ確認が未完了です。

![BugGPS 流程示意 / Workflow illustration: Record → Lock → Fix → Replay → Original-code control.](../media/buggps-workflow.webp)

## 流れ

1. **記録：** 操作、ブラウザー設定、明示した期待結果を保存します。チェックポイントは途中の状態を、重要ステップは短縮時に残す操作を指定します。
2. **固定：** 保存した `serve` コマンドでアプリを起動し、同じ失敗が 3 回（既定値）起きることを確かめます。
3. **修正：** DSH が既存の設定を使ってアプリのソースを変更します。
4. **検証：** 完全な記録を元の条件で 3 回（既定値）再生します。独立したベースラインでも元の失敗が再現して初めて `VERIFIED` とします。

## 結果の読み方

| 判定 | 意味 |
|---|---|
| `VERIFIED` | 記録した条件が成立し、新しいベースライン対照でも元の失敗を再現できました。 |
| `PASSED_UNBOUND` | 外部サーバーでは通過しましたが、実行中のコードとパッチを結び付けられません。 |
| `NEEDS_REVIEW` | 操作の無効化、否定条件のみ、ロケーター候補の変更、検査器の変更、ベースライン不一致などにより確認が必要です。 |
| `STILL_FAILING / DIFFERENT_FAILURE` | 元の失敗が続いている、または別の症状・途中条件で失敗しています。 |
| `TEST_INVALID / ENV_BLOCKED` | 検査定義が実行できない、または環境が利用できません。不具合の再現成功ではありません。 |
| `FLAKY / STALE / CASE_TAMPERED` | 結果の不一致、検証中のコード変更、固定した証拠の変更を検出しました。 |
| `NO_CODE_CHANGE` | 固定後のコードに変更はありません。修正依頼では修正と再検証を続け、検証のみの依頼では変更なしと報告します。 |
| `BUDGET_EXHAUSTED / ABORTED` | 予算上限またはキャンセルにより、証拠が揃っていません。 |

`buggps_status` は完了時刻に基づいて最新の有効な実行を表示します。過去の結果は、コード、ケース、固定情報、検査器が一致する場合にのみ現在も有効とされます。不一致の理由は `not_current_reasons` に示されます。`NO_CODE_CHANGE` はコードに変更がないという判定であり、修正成功を意味しません。

ツールのテキスト表示は最大 12,000 文字で、判定、証拠の参照先、次の操作を優先します。`output_preview: abbreviated` が表示されたら、参照先の草稿、ケース、実行記録、パッチを確認してください。完全な構造化結果と検査条件は変わりません。省略表示から検査を再構成したり、パッチを適用したりしないでください。

## 対象範囲と制限

- 検証結果は記録した場面に限ります。他の不具合がないことの証明ではありません。
- 毎回リセットできるフロントエンド状態が対象です。計測前に 1 回予備再生するため、サーバー側のデータを変更する操作は対象外です。
- 最終条件は既定で 1,000 ms、目標間隔 50 ms で確認します。サンプリングの隙間や観測期間の外は対象外です。
- 短縮は予算内で確認できた短い経路です。完全な記録を判定の基準とし、大域的な最短経路や因果関係は保証しません。
- スナップショットは Git に従い、無視された依存関係や設定を含みません。ベースラインの共有依存関係と環境入力は別に記録します。worktree はセキュリティ用のサンドボックスではありません。
- 機密らしい入力は環境変数の参照として保存しますが、検出は完全ではありません。共有前に成果物を確認してください。
- 定義と記録の整合性を確認します。shell の保護は可能な範囲での対策であり、ハッシュだけで偽造を防げるわけではありません。

[設定・全判定・詳細な制限](../../README.md)

## 証拠とフィードバック

テスト、配布パッケージ、固定した 12 件の回帰ケースは別々に記録します。過去のケースは実装の改善にも使われた拡張回帰セットであり、未知の評価セットではありません。失敗も分母に残します。

[ケースの手引き](../../bench/RECORDING-GUIDE.md) · [実行記録](../../bench/results) · [ブラウザー回帰テスト](../../test/counterexamples.test.js) · [問題を報告](https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/issues/new)

DSH のバージョン、OS、期待する動作、実際の判定、安全に共有できる再現手順を記載し、認証情報と非公開データを除いてください。

修正の確認に役立ったら、Star で応援していただけるとうれしいです。

[ホスト依存関係とパッケージの互換性確認](../host-compatibility.md)

MIT · [LICENSE](../../LICENSE)


[外部プロジェクト ChartDB の修正を再検証](../../bench/repairs/chartdb-dbml-index/README.md) · [DSH rc.5](../../bench/results/account-project-chartdb-dbml-index-2026-11-03.json) · [ChartDB の検証用ファイル: AGPLv3](../../bench/repairs/chartdb-dbml-index/LICENSE)
