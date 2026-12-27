# caption-gear

Netflix（Web 版）を Chrome で見るときに、再生速度を変え、2 本目の字幕を同時に出す拡張機能。
仕様書: https://claude.ai/artifact/2YAnW5zZsVKBTYdtotz4XT

## 使い方

| キー | 動作 |
| --- | --- |
| `[` / `]` | 0.1 倍ずつ遅く / 速く（0.25〜3.0 倍） |
| `R` | 1.0 倍に戻す |
| `V` | 2 本目の字幕の表示・非表示 |

1 本目は Netflix 本来の字幕（Netflix のメニューで選ぶ）。2 本目の言語・位置・文字の大きさ・表示のずれ・既定の再生速度は、再生ページでツールバーのボタンから開くポップアップで選ぶ。2 本目の言語は次の動画でも引き継ぐ。

## 入れ方（Chrome）

1. `chrome://extensions` を開き、右上の「デベロッパー モード」をオンにする。
2. 「パッケージ化されていない拡張機能を読み込む」で `extension/` フォルダを選ぶ。
3. コードを更新したら、同じ画面で caption-gear の再読み込みボタンを押し、Netflix のタブも再読み込みする。

Chrome 111 以上（`world: "MAIN"` のコンテンツスクリプトを使うため）。

## 開発

- `extension/` が拡張機能そのもの。ビルドは無し。
- テスト: `node --test test/`
- `tools/chrome_lab.py`: 検証用 Chrome を拡張入りで起動する（Chrome 137 以降は `--load-extension` が効かないため、パイプ経由の `Extensions.loadUnpacked` を使う）。
- `tools/reload.sh` / `tools/popup.sh <step.js> [arg]`: 拡張の再読み込み / ポップアップをタブで開いて Netflix のタブにつなぎ、手順スクリプトを実行する。
- `tools/cdp.py`: 検証用 Chrome（`--remote-debugging-port=9222`）を操作する最小の CDP クライアント。コンテナ内で `python3 cdp.py tabs|url|go|js|jsf|shot|click|key|ext …`。
