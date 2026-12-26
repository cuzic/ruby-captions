# caption-gear

Netflix（Web 版）を Firefox で見るときに、再生速度を変え、2 本目の字幕を同時に出す拡張機能。
仕様書: https://claude.ai/artifact/2YAnW5zZsVKBTYdtotz4XT

## 使い方（v0.1 時点）

| キー | 動作 |
| --- | --- |
| `[` / `]` | 0.1 倍ずつ遅く / 速く（0.25〜3.0 倍） |
| `R` | 1.0 倍に戻す |
| `V` | 2 本目の字幕の表示・非表示 |

1 本目は Netflix 本来の字幕（Netflix のメニューで選ぶ）。2 本目は日本語に固定（言語の選択は M3 で追加）。

## 開発

- `extension/` が拡張機能そのもの。ビルドは無し。`about:debugging` →「一時的なアドオンを読み込む」で `extension/manifest.json` を選ぶ。
- テスト: `node --test test/`
- 検査: `npx web-ext lint --source-dir extension`
- `tools/mn.py`: 検証用 Firefox（Marionette 有効）を操作する最小クライアント。コンテナ内で `python3 mn.py shot|url|go|js|jsf|click|key|install …`。
