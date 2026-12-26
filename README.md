# caption-gear

Netflix（Web 版）を Firefox で見るときに、再生速度を変え、2 本目の字幕を同時に出す拡張機能。
仕様書: https://claude.ai/artifact/2YAnW5zZsVKBTYdtotz4XT

## 使い方

| キー | 動作 |
| --- | --- |
| `[` / `]` | 0.1 倍ずつ遅く / 速く（0.25〜3.0 倍） |
| `R` | 1.0 倍に戻す |
| `V` | 2 本目の字幕の表示・非表示 |

1 本目は Netflix 本来の字幕（Netflix のメニューで選ぶ）。2 本目の言語・位置・文字の大きさ・表示のずれ・既定の再生速度は、再生ページでツールバーのボタンから開くポップアップで選ぶ。2 本目の言語は次の動画でも引き継ぐ。

## 自分の Firefox に入れる（AMO の非公開署名）

1. https://addons.mozilla.org/developers/addon/api/key/ で API キーを発行する。
2. `~/.config/caption-gear/amo.env` を作り（`chmod 600`）、`WEB_EXT_API_KEY=` と `WEB_EXT_API_SECRET=` の 2 行を書く。
3. `scripts/sign.sh` を実行すると、署名済みの `dist/*.xpi` ができる。Firefox にドラッグ＆ドロップで入れる。
4. 版を上げるときは `extension/manifest.json` の `version` を上げてから署名する（同じ版は再署名できない）。

## 開発

- `extension/` が拡張機能そのもの。ビルドは無し。`about:debugging` →「一時的なアドオンを読み込む」で `extension/manifest.json` を選ぶ。
- テスト: `node --test test/`
- 検査: `npx web-ext lint --source-dir extension`
- `tools/mn.py`: 検証用 Firefox（Marionette 有効）を操作する最小クライアント。コンテナ内で `python3 mn.py shot|url|go|js|jsf|click|key|install …`。
- `tools/popup.py`: ポップアップをタブで開いて操作する（`chromejs` と同じく Firefox を `MOZ_REMOTE_ALLOW_SYSTEM_ACCESS=1` で起動しておく）。
