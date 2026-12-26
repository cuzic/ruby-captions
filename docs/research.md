# caption-gear 関連技術リサーチ (2026-12-26)

目的: Firefox 拡張で Netflix などの (1) 再生速度変更 (2) 複数字幕の同時表示 を行う。

## 1. 既存の拡張 (参考実装)

| 名前 | 内容 | 参考になる点 |
|---|---|---|
| NflxMultiSubs 2021 (AMO) | Netflix 第2字幕。MIT, Firefox は MV2 のまま (Chrome は MV3 実験) | Netflix 専用の字幕取得・描画の実例 |
| Subpair (AMO) | Netflix/Jellyfin で 2 行字幕、トランスクリプト、1 行リプレイ | UI の機能セット |
| NDualSubs, Bilingual Subtitles for Netflix (AMO) | Netflix 2 言語字幕 | |
| Language Reactor | 2 言語字幕 + 再生コントロール。Firefox 版は実質未整備 | 機能の到達点 |
| DeeFrancois/netflix-dual-subs (GitHub, GPL-3.0) | 自動翻訳で第2字幕 | GPL なのでコード流用は注意 |
| dualsubs/netflix (GitHub) | Netflix 2 言語字幕 | |
| crunchyroll-dual-subs (GitHub) | VTT を取得・パースして 2 トラック表示 | 他サービス対応の例 |
| Netflix Speed Controller (AMO), Video Speed Controller | 再生速度 | 速度変更の実装例 |

→ 「Firefox で、速度+複数字幕+複数サービス」を満たすメンテされた OSS は見当たらない。

## 2. 字幕データの取得方法 (Netflix)

Netflix は字幕を `<track>` で持たない。プレイヤーが API から manifest (JSON) を受け取り、
その中の `timedtexttracks` に言語ごとの字幕 URL (CDN) が入っている。

既存拡張の定番手法 (rsimmons の gist, funkyremi の gist):

1. **ページ側 (MAIN world) で `JSON.parse` / `JSON.stringify` をラップ**
   - `JSON.stringify` フック: manifest リクエストの `params.profiles` に字幕形式 (例 `webvtt-lssdh-ios8`) を足す → TTML でなく WebVTT がもらえる
   - `JSON.parse` フック: 結果に `movieId` と `timedtexttracks` があれば横取りする
2. 全言語の字幕 URL が手に入るので、表示したい 2 言語分を fetch してパース
3. `video.currentTime` に合わせて自前のオーバーレイ div に描画

注意:
- 非公開の内部仕様。Netflix 側の変更で壊れる前提で、取得部分は小さく隔離する
- 形式は WebVTT / TTML(DFXP) / IMSC 1.1 があり得る。日本語字幕はルビ・縦書きのため
  画像字幕や IMSC の特殊表現になる場合がある (未検証。実物で確認が必要)
- `timedtexttracks` には「その地域で出ていない言語」も含まれることがある (NflxMultiSubs が第2字幕に利用)

Firefox 独自の代替手段:
- `webRequest.filterResponseData` (StreamFilter): レスポンス本文をネットワーク層で読める/書き換えられる。
  Chrome MV3 には無い。MV3 では `webRequestFilterResponse` 権限が必要 (Firefox 110+)。
  manifest レスポンスを直接読めるので JSON.parse フックより堅い可能性がある
- `wrappedJSObject` / `exportFunction` / `cloneInto`: content script からページの関数を差し替えられる (Firefox 専用)

## 3. 再生速度

- 基本は `document.querySelector('video').playbackRate = x` (Video Speed Controller 等と同じ)
- Netflix は video 要素への **書き込み** を嫌う: `currentTime` を直接セットするとエラー (M7375 系) になる報告あり。
  seek はプレイヤー内部 API を使う:
  `netflix.appContext.state.playerApp.getAPI().videoPlayer` → `getAllPlayerSessionIds()` →
  `getVideoPlayerBySessionId(id).seek(ms)` (MAIN world からのみ呼べる。2017–2020 の情報なので要再確認)
- `playbackRate` 書き込みが Netflix でエラーになるという報告は見つからず。プレイヤーが速度を戻す場合に備え
  `ratechange` を監視して再適用する
- 他サービス (YouTube, Prime Video 等) は `playbackRate` だけでほぼ足りる

## 4. Firefox 拡張の基盤

- **Manifest V3**: Firefox 128+ で content script の `"world": "MAIN"` が使える
  (MAIN world の script は WebExtension API 不可 → ISOLATED 側と `window.postMessage` / CustomEvent で通信)
- Firefox MV3 は blocking webRequest も残っている (Chrome と違う)。background は event page
- ビルド: WXT (Firefox/Chrome 両対応, MAIN world content script を定義できる) か、素の manifest + esbuild
- 配布: AMO 署名必須。ソースが minify されている場合はソース提出

## 5. 描画 (オーバーレイ)

- 字幕 div は Netflix がフルスクリーンにする **コンテナ要素の中** に置く (body 直下だと全画面で消える)
- Netflix 本来の字幕 (`.player-timedtext`) は CSS で隠すか、そのまま 1 本目として使う
- cue の検索は `timeupdate` (~4Hz) だと遅れるので `requestAnimationFrame` か
  `video.requestVideoFrameCallback` で回す
- 速度変更時も `currentTime` 基準なら同期は自動で合う

## 6. 制約・リスク

- **DRM**: Firefox は Widevine CDM。映像の中身は触れないが、字幕・速度には影響なし。
  Linux の Firefox は解像度上限 (720p/1080p) の報告が食い違っている
- **規約**: 字幕の取得・保存は各サービスの利用規約に抵触し得る。字幕をファイルとして保存・配布する機能は避け、
  表示のみにとどめるのが無難
- **壊れやすさ**: サービス側の内部仕様依存。サービスごとに「字幕 URL 取得アダプタ」を分ける

## 7. 推奨の最小構成 (案)

1. Netflix のみ、MV3、Firefox 128+
2. MAIN world script: `JSON.parse`/`stringify` フックで `timedtexttracks` を取得 → postMessage
3. ISOLATED script: 2 言語を fetch → WebVTT パース → オーバーレイ描画、速度キー (例 `[` `]`)
4. 設定は popup + `storage.local` (言語 2 つ、速度既定値)
5. 動いたら他サービスのアダプタを追加

## 出典

- https://gist.github.com/rsimmons/9d2115525efc97a0363812732542cdde
- https://gist.github.com/funkyremi/1ecf4dba9308063eca70b40dde3755db
- https://dev.to/_funlingo_/how-chrome-extensions-inject-dual-subtitles-into-netflix-and-why-its-harder-than-it-looks-2216
- https://addons.mozilla.org/firefox/addon/nflxmultisubs-2021/
- https://addons.mozilla.org/firefox/addon/subpair/
- https://github.com/DeeFrancois/netflix-dual-subs
- https://raw.githubusercontent.com/AndyNoob/crunchyroll-dual-subs/refs/heads/main/README.md
- https://blog.mozilla.org/addons/2024/07/10/manifest-v3-updates-landed-in-firefox-128/
- https://bugzilla.mozilla.org/show_bug.cgi?id=1736575
- https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/webRequest/filterResponseData
- https://bugzilla.mozilla.org/show_bug.cgi?id=1809235
- https://wxt.dev/api/wxt/interfaces/mainworldcontentscriptdefinition
- https://gist.github.com/Venryx/f6d905a62f335d1bddc61f2f2fe8b272
- https://kiwix.lema.org/stackoverflow.com_en_all_2023-11/questions/42105028/netflix-video-player-in-chrome-how-to-seek
- https://addons.mozilla.org/firefox/addon/netflix-speed-controller/
- https://www.ghacks.net/2018/02/12/watch-netflix-in-1080p-on-linux-and-unsupported-browsers/
- https://support.mozilla.org/bn/questions/1543349
