// The built extension (dist/extension) on a fake Netflix watch page: the yardstick for the WXT/TS move.
import {test as base, expect, chromium, type BrowserContext, type Page, type Worker} from '@playwright/test';
import path from 'node:path';
import {existsSync, readFileSync} from 'node:fs';
import {PACKS} from '../lib/packs/catalog';

const EXT = path.resolve(__dirname, '../dist/extension');
const CDN = 'https://ipv4-c001-test.oca.nflxvideo.net/';
const VTT = `WEBVTT

1
00:00:01.000 --> 00:00:03.000
I'm going to the station.

2
00:00:03.000 --> 00:00:05.000
Where are you?

3
00:00:05.000 --> 00:00:07.000
Let's get out of here.

4
00:00:07.500 --> 00:00:09.000
The hanger is here.

5
00:00:12.000 --> 00:00:14.000
What a tragedy.
`;
const DE = `WEBVTT

1
00:00:01.000 --> 00:00:03.000
Ich verstehe das Mädchen nicht. [Lachen]
`;
const ES = `WEBVTT

1
00:00:01.000 --> 00:00:03.000
¿Dónde está la señora? [Risas]
`;
const IT = `WEBVTT

1
00:00:01.000 --> 00:00:03.000
Ciao, grazie, l'amico! [Risate]
`;
const HI = `WEBVTT

1
00:00:01.000 --> 00:00:03.000
आप बहुत अच्छा हैं। [हँसी] Hello
`;
const AR = `WEBVTT

1
00:00:01.000 --> 00:00:03.000
شكراً يا صديقي [ضحك] Hello
`;
const ID = `WEBVTT

1
00:00:01.000 --> 00:00:03.000
Terima kasih, mereka tidak [tertawa]
`;
const VI = `WEBVTT

1
00:00:01.000 --> 00:00:03.000
Tôi là Nguyễn, không OK [cười]
`;
const TH = `WEBVTT

1
00:00:01.000 --> 00:00:03.000
เธอ ขอบคุณครับ [หัวเราะ] OK
`;
const PT = `WEBVTT

1
00:00:01.000 --> 00:00:03.000
Não, mãe! Obrigado. [Risos]
`;
const FR = `WEBVTT

1
00:00:01.000 --> 00:00:03.000
L'homme, c'est bon. [Rires]
`;
const ZH = `WEBVTT

1
00:00:01.000 --> 00:00:03.000
[笑声]我们不是朋友
`;
const KO = `WEBVTT

1
00:00:01.000 --> 00:00:03.000
감사합니다. [웃음]

2
00:00:10.000 --> 00:00:12.000
학교에서 만나자

3
00:00:12.000 --> 00:00:14.000
사기 당했어?
`;
const JA = `WEBVTT

1
00:00:01.000 --> 00:00:03.000
駅に行くところだ

2
00:00:03.000 --> 00:00:05.000
どこにいるの？

3
00:00:10.000 --> 00:00:12.000
学校で会おう
`;
const track = (lang: string, label: string, file: string) =>
  ({new_track_id: lang, language: lang, languageDescription: label, rawTrackType: 'subtitles', ttDownloadables: {'webvtt-lssdh-ios8': {urls: [{url: CDN + file}]}}});
const MANIFEST = JSON.stringify({result: {movieId: 80000001, timedtexttracks: [track('en', 'English', 'en.vtt'), track('ja', '日本語', 'ja.vtt'), track('ko', '한국어', 'ko.vtt'), track('de', 'Deutsch', 'de.vtt'), track('es', 'Español', 'es.vtt'), track('it', 'Italiano', 'it.vtt'), track('hi', 'हिन्दी', 'hi.vtt'), track('ar', 'العربية', 'ar.vtt'), track('id', 'Bahasa Indonesia', 'id.vtt'), track('fr', 'Français', 'fr.vtt'), track('pt', 'Português', 'pt.vtt'), track('zh', '中文', 'zh.vtt'), track('vi', 'Tiếng Việt', 'vi.vtt'), track('th', 'ไทย', 'th.vtt')]}});
// The player, a video whose currentTime the test sets, and a manifest parsed the way Netflix's player does.
const PAGE = `<!doctype html><html><head><meta name="viewport" content="width=device-width"></head>
<body style="margin:0;background:#000"><div data-uia="player" style="position:fixed;inset:0">
<video data-uia="video-canvas" style="position:absolute;inset:0;width:100%;height:100%"></video></div>
<script>
window.seeks = [];
addEventListener('message', e => { if (e.data && e.data.source === 'ruby-captions-iso') seeks.push(e.data); });
JSON.parse(${JSON.stringify(MANIFEST)});
</script></body></html>`;

const test = base.extend<{context: BrowserContext; sw: Worker; page: Page}>({
  context: async ({}, use) => {
    const context = await chromium.launchPersistentContext('', {channel: 'chromium', viewport: {width: 1280, height: 720},
      args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`]});
    await context.route('https://www.netflix.com/**', r => r.fulfill({contentType: 'text/html', body: PAGE}));
    await context.route(CDN + '**', r => r.fulfill({contentType: 'text/vtt', body: r.request().url().endsWith('ja.vtt') ? JA : r.request().url().endsWith('ko.vtt') ? KO : r.request().url().endsWith('de.vtt') ? DE : r.request().url().endsWith('es.vtt') ? ES : r.request().url().endsWith('it.vtt') ? IT : r.request().url().endsWith('hi.vtt') ? HI : r.request().url().endsWith('ar.vtt') ? AR : r.request().url().endsWith('id.vtt') ? ID : r.request().url().endsWith('fr.vtt') ? FR : r.request().url().endsWith('pt.vtt') ? PT : r.request().url().endsWith('zh.vtt') ? ZH : r.request().url().endsWith('vi.vtt') ? VI : r.request().url().endsWith('th.vtt') ? TH : VTT}));
    await use(context);
    await context.close();
  },
  sw: async ({context}, use) => { await use(context.serviceWorkers()[0] || await context.waitForEvent('serviceworker')); },
  page: async ({context, sw}, use) => {
    await sw.evaluate(() => chrome.storage.local.set({settings: {second: {lang: 'en', cc: false}}}));
    await use(await context.newPage());
  },
});

const stored = (sw: Worker) => sw.evaluate(async () => (await chrome.storage.local.get('settings')).settings as Record<string, unknown>);
const at = (page: Page, t: number) => page.evaluate(t => { document.querySelector('video')!.currentTime = t; }, t);
// open shadow root of the overlay: queried from the page, events dispatched there reach the content script's listeners
const inShadow = (page: Page, sel: string) => page.evaluate(sel => {
  const el = document.querySelector('[data-ruby-captions]')?.shadowRoot?.querySelector(sel);
  return el ? {text: el.textContent, display: getComputedStyle(el).display, cls: el.className} : null;
}, sel);
const pointer = (page: Page, sel: string, x0 = 100, x1 = x0) => page.evaluate(({sel, x0, x1}) => {
  const el = document.querySelector('[data-ruby-captions]')!.shadowRoot!.querySelector(sel)!;
  el.dispatchEvent(new PointerEvent('pointerdown', {bubbles: true, composed: true, clientX: x0}));
  el.dispatchEvent(new PointerEvent('pointerup', {bubbles: true, composed: true, clientX: x1}));
}, {sel, x0, x1});

test('second subtitle with katakana ruby', async ({page}) => {
  await page.goto('https://www.netflix.com/watch/80000001');
  await at(page, 1.5);
  await expect.poll(() => inShadow(page, '.sub').then(e => e?.text), {timeout: 20_000}).toMatch(/station.*[ァ-ヶ]/); // basic words get no kana
  expect((await inShadow(page, '.sub'))!.cls).toContain('k');
});

// hanger is not among the 10000 most frequent words: the line is drawn when those are read, and drawn once more when all are
test('a rare word of the line on screen gets its kana when the whole dictionary is read', async ({page}) => {
  await page.goto('https://www.netflix.com/watch/80000001');
  await at(page, 8);
  await expect.poll(() => inShadow(page, '.sub').then(e => e?.text), {timeout: 20_000}).toMatch(/hanger.*[ァ-ヶ]/);
});

test('Indian English: retroflex t d underlined in the English kana, FACE as エー', async ({page, sw}) => {
  await sw.evaluate(() => chrome.storage.local.set({settings: {second: {lang: 'en', cc: false}, enAccent: 'in', skip: 0}}));
  await page.goto('https://www.netflix.com/watch/80000001');
  await at(page, 1.5);
  // station: s ʈ eː ʃ ə n, the ʈ underlined
  await expect.poll(() => page.evaluate(() => [...document.querySelector('[data-ruby-captions]')!.shadowRoot!.querySelectorAll('.sub rt')].map(r => r.textContent).join(' ')),
    {timeout: 20_000}).toContain('ㇲテーシャン');
  const rs = await page.evaluate(() => [...document.querySelector('[data-ruby-captions]')!.shadowRoot!.querySelectorAll('.sub rt .rs')].map(e => e.textContent + ':' + getComputedStyle(e).borderBottomStyle));
  expect(rs).toContain('テ:solid');
});

// settings.watch: the line now is the page's media title (a watch's music controls show it), its kana the artist; off: the page's own again
test('the line now as the media title for a watch', async ({page, sw}) => {
  await sw.evaluate(() => chrome.storage.local.set({settings: {second: {lang: 'en', cc: false}, watch: true}}));
  await page.goto('https://www.netflix.com/watch/80000001');
  await page.evaluate(() => { navigator.mediaSession.metadata = new MediaMetadata({title: 'Episode 1', artwork: [{src: 'https://www.netflix.com/a.png'}]}); });
  await at(page, 1.5);
  const meta = () => page.evaluate(() => { const m = navigator.mediaSession.metadata; return m && [m.title, m.artist, m.album]; });
  // the basic words (settings.skip, 500 by default) have no kana: as written
  await expect.poll(meta, {timeout: 20_000}).toEqual([expect.stringContaining('station'), expect.stringMatching(/going .*ㇲテイシャン/), 'Episode 1']);
  await sw.evaluate(() => chrome.storage.local.set({settings: {second: {lang: 'en', cc: false}, watch: false}}));
  await expect.poll(meta).toEqual(['Episode 1', '', '']);
});

test('portrait: lines below the video, no .sub', async ({page}) => {
  await page.setViewportSize({width: 412, height: 915});
  await page.goto('https://www.netflix.com/watch/80000001');
  await at(page, 1.5);
  await expect.poll(() => inShadow(page, '.tr .cue.cur').then(e => e?.text), {timeout: 20_000}).toContain('station');
  expect((await inShadow(page, '.tr'))!.display).toBe('block');
  expect((await inShadow(page, '.sub'))!.display).toBe('none');
});

test('panel opens, closes and saves a choice', async ({page, sw}) => {
  await page.goto('https://www.netflix.com/watch/80000001');
  await expect.poll(() => inShadow(page, '.spd')).toBeTruthy();
  await pointer(page, '.spd');
  expect((await inShadow(page, '.panel'))!.cls).toContain('on');
  await pointer(page, 'button[data-c=kana][data-v=ipa]');
  await expect.poll(() => stored(sw).then(s => s.kana)).toBe('ipa');
  await expect.poll(() => inShadow(page, 'button[data-c=kana][data-v=ipa]').then(e => e!.cls)).toContain('cur');
  await pointer(page, 'button[data-c=enAccent][data-v=uk]');
  await expect.poll(() => stored(sw).then(s => s.enAccent)).toBe('uk');
  await pointer(page, 'button[data-c=enAccent][data-v=in]');
  await expect.poll(() => stored(sw).then(s => s.enAccent)).toBe('in');
  expect(await inShadow(page, 'button[data-c=enAccent][data-v=au]')).toBeTruthy();
  // the second subtitle is picked here too, without reloading (the same form as the popup's)
  await pointer(page, 'button[data-c=second][data-v=""]');
  await expect.poll(() => stored(sw).then(s => s.second)).toBeNull();
  await pointer(page, 'button[data-close]');
  expect((await inShadow(page, '.panel'))!.cls).not.toContain('on');
});

test('lines below: tap and swipes ask the page to seek', async ({page}) => {
  await page.setViewportSize({width: 412, height: 915});
  await page.goto('https://www.netflix.com/watch/80000001');
  await at(page, 3.5); // line 2 is current
  await expect.poll(() => inShadow(page, '.tr .cue.cur').then(e => e?.text), {timeout: 20_000}).toContain('Where');
  await pointer(page, '.tr .cue[data-i="0"]'); // tap: that line
  await pointer(page, '.tr .cue.cur', 300, 200); // swipe left: the next line
  await pointer(page, '.tr .cue.cur', 200, 300); // swipe right while a line shows: the one before it
  await expect.poll(() => page.evaluate(() => (window as any).seeks.map((s: any) => s.toMs))).toEqual([1000, 5000, 1000]);
});

test('pair: Netflix Japanese under each line', async ({page, sw}) => {
  await sw.evaluate(() => chrome.storage.local.set({settings: {second: {lang: 'en', cc: false}, below: 'pair'}}));
  await page.setViewportSize({width: 412, height: 915});
  await page.goto('https://www.netflix.com/watch/80000001');
  await at(page, 1.5);
  await expect.poll(() => inShadow(page, '.tr .cue.cur .ja').then(e => e?.text), {timeout: 20_000}).toBe('駅に行くところだ');
});

// Inside Saya (a stand-in bridge here): the screen is kept on even when the video plays before the player box exists
test('keepOn after a /browse → /watch move', async ({page, sw}) => {
  await sw.evaluate(() => {
    const g = globalThis as unknown as {ops: unknown[]}; g.ops = [];
    const orig = chrome.runtime.sendMessage.bind(chrome.runtime);
    (chrome.runtime as unknown as {sendMessage: unknown}).sendMessage = (id: unknown, m: {op: string; args: {value?: unknown}}) => {
      if (typeof id !== 'string') return orig(id as never);
      g.ops.push([m.op, m.args.value]);
      return Promise.resolve(m.op === 'saya.hello' ? {ok: true, result: {saya: true, caps: ['display.brightness', 'audio.volume', 'display.keepOn']}} : {ok: true, result: m.args.value});
    };
  });
  await page.goto('https://www.netflix.com/browse');
  await page.evaluate(() => document.querySelector('[data-uia="player"]')!.remove()); // browse: no player
  await page.waitForTimeout(500);
  await page.evaluate(() => { // SPA move: video starts playing, the player box comes a moment later
    const v = document.createElement('video'); v.muted = true;
    const c = document.createElement('canvas'); c.getContext('2d')!.fillRect(0, 0, 10, 10);
    v.srcObject = c.captureStream(10); document.body.append(v); v.play();
    setTimeout(() => { const p = document.createElement('div'); p.dataset.uia = 'player'; document.body.append(p); p.append(v); }, 300);
  });
  await expect.poll(() => sw.evaluate(() => JSON.stringify((globalThis as unknown as {ops: unknown[]}).ops)), {timeout: 5000}).toContain('["display.keepOn",true]');
  await page.evaluate(() => document.querySelector('video')!.pause());
  await expect.poll(() => sw.evaluate(() => JSON.stringify((globalThis as unknown as {ops: unknown[]}).ops)), {timeout: 5000}).toContain('["display.keepOn",false]');
});

test('Korean second subtitle: kana by sound', async ({page, sw}) => {
  await sw.evaluate(() => chrome.storage.local.set({settings: {second: {lang: 'ko', cc: false}}}));
  await page.goto('https://www.netflix.com/watch/80000001');
  await at(page, 1.5);
  await expect.poll(() => inShadow(page, '.sub rt').then(e => e?.text), {timeout: 20_000}).toBe('カムサハムニダ');
  const sub = (await inShadow(page, '.sub'))!;
  expect(sub.cls).toContain('k');
  expect(sub.text).toContain('[웃음]'); // the CC description stays, without kana
});

test('taps on the player: each third does its setting', async ({page, sw}) => {
  await sw.evaluate(() => chrome.storage.local.set({settings: {second: {lang: 'en', cc: false}, tapR: 'nextLine'}}));
  await page.setViewportSize({width: 915, height: 412});
  await page.goto('https://www.netflix.com/watch/80000001');
  await at(page, 1.5);
  await expect.poll(() => inShadow(page, '.tr .cue.cur').then(e => e?.text), {timeout: 20_000}).toBeTruthy();
  const tap = (x: number) => page.evaluate(x => {
    const v = document.querySelector('video')!;
    for (const t of ['pointerdown', 'pointerup']) v.dispatchEvent(new PointerEvent(t, {bubbles: true, pointerType: 'touch', pointerId: 7, clientX: x, clientY: 200}));
  }, x);
  await tap(450); // middle: stop / start at once (no double tap there)
  await tap(50); await tap(50); // left twice: back 10 s
  await tap(800); // right once (sits out the double tap wait): the next line
  await expect.poll(() => page.evaluate(() => (window as any).seeks.map((s: any) => s.type + (s.deltaMs ?? s.toMs ?? '')))).toEqual(['toggle', 'seek-10000', 'seek3000']);
});

test('German second subtitle: kana from the IPA dictionary', async ({page, sw}) => {
  await sw.evaluate(() => chrome.storage.local.set({settings: {second: {lang: 'de', cc: false}}}));
  await page.goto('https://www.netflix.com/watch/80000001');
  await at(page, 1.5);
  await expect.poll(() => page.evaluate(() => [...document.querySelector('[data-ruby-captions]')!.shadowRoot!.querySelectorAll('.sub rt')].map(r => r.textContent).join(' ')),
    {timeout: 20_000}).toBe('イッヒ フェアシュテーエ ダス メートヒェン ニヒト'); // メートヒェン: the dictionary's long e (spelling rules say メト)
  expect((await inShadow(page, '.sub'))!.text).toContain('[Lachen]');
});

test('Spanish second subtitle: kana by spelling rules, ¿ and [Risas] stay plain', async ({page, sw}) => {
  await sw.evaluate(() => chrome.storage.local.set({settings: {second: {lang: 'es', cc: false}}}));
  await page.goto('https://www.netflix.com/watch/80000001');
  await at(page, 1.5);
  await expect.poll(() => page.evaluate(() => [...document.querySelector('[data-ruby-captions]')!.shadowRoot!.querySelectorAll('.sub rt')].map(r => r.textContent).join(' ')),
    {timeout: 20_000}).toBe('ドンデ エスタ ラ セニョラ');
  expect((await inShadow(page, '.sub'))!.text).toContain('[Risas]');
});

test('French second subtitle: kana from the IPA model, elision joined, [Rires] stays plain', async ({page, sw}) => {
  await sw.evaluate(() => chrome.storage.local.set({settings: {second: {lang: 'fr', cc: false}}}));
  await page.goto('https://www.netflix.com/watch/80000001');
  await at(page, 1.5);
  await expect.poll(() => page.evaluate(() => [...document.querySelector('[data-ruby-captions]')!.shadowRoot!.querySelectorAll('.sub rt')].map(r => r.textContent).join(' ')),
    {timeout: 20_000}).toBe('ロム セ ボン');
  expect((await inShadow(page, '.sub'))!.text).toContain('[Rires]');
});

test('Chinese second subtitle: pinyin by tone with 不 changed, [笑声] stays plain', async ({page, sw}) => {
  await sw.evaluate(() => chrome.storage.local.set({settings: {second: {lang: 'zh', cc: false}}}));
  await page.goto('https://www.netflix.com/watch/80000001');
  await at(page, 1.5);
  await expect.poll(() => page.evaluate(() => [...document.querySelector('[data-ruby-captions]')!.shadowRoot!.querySelectorAll('.sub rt')].map(r => r.textContent).join(' ')),
    {timeout: 20_000}).toBe('wǒmen búshì péngyou');
  expect((await inShadow(page, '.sub'))!.text).toContain('[笑声]');
});

test('Chinese second subtitle with zhRuby kana: kana, tone lines, 不 changed, [笑声] stays plain', async ({page, sw}) => {
  await sw.evaluate(() => chrome.storage.local.set({settings: {second: {lang: 'zh', cc: false}, zhRuby: 'kana'}}));
  await page.goto('https://www.netflix.com/watch/80000001');
  await at(page, 1.5);
  await expect.poll(() => page.evaluate(() => [...document.querySelector('[data-ruby-captions]')!.shadowRoot!.querySelectorAll('.sub rt')].map(r => r.textContent).join(' ')),
    {timeout: 20_000}).toBe('\uE000ウォー\u2062\u2062˨˩˦メン \uE000ブー\u2062˧˥\uE000シー\u2062˥˩ \uE000ペン\u2062˧˥ヨウ');
  expect((await inShadow(page, '.sub'))!.text).toContain('[笑声]');
});

test('Italian second subtitle: kana by spelling rules, l\'amico joined, [Risate] stays plain', async ({page, sw}) => {
  await sw.evaluate(() => chrome.storage.local.set({settings: {second: {lang: 'it', cc: false}}}));
  await page.goto('https://www.netflix.com/watch/80000001');
  await at(page, 1.5);
  await expect.poll(() => page.evaluate(() => [...document.querySelector('[data-ruby-captions]')!.shadowRoot!.querySelectorAll('.sub rt')].map(r => r.textContent).join(' ')),
    {timeout: 20_000}).toBe('チャオ グラッツィエ ラミコ');
  expect((await inShadow(page, '.sub'))!.text).toContain('[Risate]');
});

test('Portuguese second subtitle: kana from the IPA model, [Risos] stays plain', async ({page, sw}) => {
  await sw.evaluate(() => chrome.storage.local.set({settings: {second: {lang: 'pt', cc: false}}}));
  await page.goto('https://www.netflix.com/watch/80000001');
  await at(page, 1.5);
  await expect.poll(() => page.evaluate(() => [...document.querySelector('[data-ruby-captions]')!.shadowRoot!.querySelectorAll('.sub rt')].map(r => r.textContent).join(' ')),
    {timeout: 20_000}).toBe('ナォン マィン オブリガドゥ');
  expect((await inShadow(page, '.sub'))!.text).toContain('[Risos]');
});

test('Hindi second subtitle: kana by spelling rules, [हँसी] and Latin Hinglish stay plain', async ({page, sw}) => {
  await sw.evaluate(() => chrome.storage.local.set({settings: {second: {lang: 'hi', cc: false}}}));
  await page.goto('https://www.netflix.com/watch/80000001');
  await at(page, 1.5);
  await expect.poll(() => page.evaluate(() => [...document.querySelector('[data-ruby-captions]')!.shadowRoot!.querySelectorAll('.sub rt')].map(r => r.textContent).join(' ')),
    {timeout: 20_000}).toBe('アープ バフト アッチャー ヘーン');
  expect((await inShadow(page, '.sub'))!.text).toContain('[हँसी]');
  // the base is one inline-block, so Chrome does not pull ं off है under the wider kana
  expect(await page.evaluate(() => [...document.querySelector('[data-ruby-captions]')!.shadowRoot!.querySelectorAll('.sub ruby > .b')].map(b => b.textContent + ':' + getComputedStyle(b).display).join(' '))).toContain('हैं:inline-block');
});

test('Arabic second subtitle: kana from the spelling table, right to left, [ضحك] and Latin stay plain', async ({page, sw}) => {
  await sw.evaluate(() => chrome.storage.local.set({settings: {second: {lang: 'ar', cc: false}}}));
  await page.goto('https://www.netflix.com/watch/80000001');
  await at(page, 1.5);
  await expect.poll(() => page.evaluate(() => [...document.querySelector('[data-ruby-captions]')!.shadowRoot!.querySelectorAll('.sub rt')].map(r => r.textContent).join(' ')),
    {timeout: 20_000}).toBe('シュクラン ヤー サディーキー');
  expect((await inShadow(page, '.sub'))!.text).toContain('[ضحك]');
  // right to left: the first word is the rightmost, and each rt sits above its own word (its center inside the word's span, its middle higher than the word's)
  const boxes = await page.evaluate(() => [...document.querySelector('[data-ruby-captions]')!.shadowRoot!.querySelectorAll('.sub ruby')].map(r => {
    const rt = r.querySelector('rt')!.getBoundingClientRect(), all = r.getBoundingClientRect();
    const word = r.querySelector('.b')!, range = document.createRange();
    range.selectNodeContents(word);
    const w = range.getBoundingClientRect();
    return {wordLeft: w.left, wordRight: w.right, wordMid: (w.top + w.bottom) / 2, rtCenter: (rt.left + rt.right) / 2, rtMid: (rt.top + rt.bottom) / 2, all: all.right};
  }));
  expect(boxes).toHaveLength(3);
  for (const b of boxes) {
    expect(b.rtCenter).toBeGreaterThan(b.wordLeft - 1);
    expect(b.rtCenter).toBeLessThan(b.wordRight + 1);
    expect(b.rtMid).toBeLessThan(b.wordMid);
  }
  expect(boxes[0]!.wordLeft).toBeGreaterThan(boxes[1]!.wordLeft); // the first word is to the right of the second
  expect(boxes[1]!.wordLeft).toBeGreaterThan(boxes[2]!.wordLeft);
  // the lines under the video (portrait) are right to left too
  await page.setViewportSize({width: 412, height: 915});
  await expect.poll(() => page.evaluate(() => [...document.querySelector('[data-ruby-captions]')!.shadowRoot!.querySelectorAll('.tr .cue.cur > div')].map(d => getComputedStyle(d).direction)),
    {timeout: 20_000}).toEqual(['rtl']);
  expect((await inShadow(page, '.tr .cue.cur'))!.text).toContain('シュクラン');
});

test('Indonesian second subtitle: kana by spelling rules, e from the table, ə underlined, [tertawa] stays plain', async ({page, sw}) => {
  await sw.evaluate(() => chrome.storage.local.set({settings: {second: {lang: 'id', cc: false}}}));
  await page.goto('https://www.netflix.com/watch/80000001');
  await at(page, 1.5);
  // mereka: the e of me is ə (underlined), the e of re is e (from the table)
  await expect.poll(() => page.evaluate(() => [...document.querySelector('[data-ruby-captions]')!.shadowRoot!.querySelectorAll('.sub rt')].map(r => r.textContent).join(' ')),
    {timeout: 20_000}).toBe('トゥリマ カシ ムレカ ティダッ');
  expect((await inShadow(page, '.sub'))!.text).toContain('[tertawa]');
  expect(await page.evaluate(() => [...document.querySelector('[data-ruby-captions]')!.shadowRoot!.querySelectorAll('.sub rt .rs')].map(r => r.textContent).join(' '))).toBe('トゥ ム');
});

test('Vietnamese second subtitle: kana with the tone line (U+E000 ... Chao letters, ˀ for ngã and nặng), ơ â ư underlined, English and [cười] stay plain', async ({page, sw}) => {
  await sw.evaluate(() => chrome.storage.local.set({settings: {second: {lang: 'vi', cc: false}}}));
  await page.goto('https://www.netflix.com/watch/80000001');
  await at(page, 1.5);
  // Nguyễn is ngã: ˀ after the kana, U+2062 for each kana after the first, the hint U+2061, then ˧˥
  await expect.poll(() => page.evaluate(() => [...document.querySelector('[data-ruby-captions]')!.shadowRoot!.querySelectorAll('.sub rt')].map(r => r.textContent).join(' ')),
    {timeout: 20_000}).toBe('\uE000トイ\u2062˧ \uE000ラ˨˩ \uE000グエンˀ\u2062\u2062\u2061˧˥ \uE000コン\u2062˧');
  expect((await inShadow(page, '.sub'))!.text).toContain('OK [cười]');
});

test('Thai second subtitle: cut into words, kana with the tone line (U+E000 ... Chao letters), ʰ after aspirated kana, ɯ ɤ underlined, English and [หัวเราะ] stay plain', async ({page, sw}) => {
  await sw.evaluate(() => chrome.storage.local.set({settings: {second: {lang: 'th', cc: false}}}));
  await page.goto('https://www.netflix.com/watch/80000001');
  await at(page, 1.5);
  // เธอ, then ขอบ คุณ ครับ: one ruby per word; U+2062 for each kana after the first, U+2063 for each ʰ, ㇷ゚ is one kana
  await expect.poll(() => page.evaluate(() => [...document.querySelector('[data-ruby-captions]')!.shadowRoot!.querySelectorAll('.sub rt')].map(r => r.textContent).join(' ')),
    {timeout: 20_000}).toBe('\uE000トʰー\u2062\u2063˧ \uE000コʰーㇷ\u309A\u2062\u2062\u2063˨˩ \uE000クʰン\u2062\u2063˧ \uE000クʰラㇷ\u309A\u2062\u2062\u2063˦˥');
  expect((await inShadow(page, '.sub'))!.text).toContain('[หัวเราะ] OK');
  expect(await page.evaluate(() => [...document.querySelector('[data-ruby-captions]')!.shadowRoot!.querySelectorAll('.sub rt .rs')].map(r => r.textContent).join(' '))).toBe('\uE000トʰー\u2062\u2063˧');
});

// The language pack ko-hanja: with RC_BUNDLE_PACKS=ko-hanja pnpm build it is in the extension and nothing is downloaded; otherwise it comes
// from jsDelivr (stood in for here, with the CORS header it sends). Either way the files read are the catalog's.
const built = existsSync(path.join(EXT, 'packs/ko-hanja')), P = PACKS['ko-hanja']!;
// jsDelivr stood in for, with the files of assets/; fail: no answer (raw.githubusercontent.com never answers); the URLs asked for
async function routeCdn(context: BrowserContext, fail = () => false) {
  const urls: string[] = [];
  await context.route('https://raw.githubusercontent.com/**', r => r.abort());
  await context.route('https://cdn.jsdelivr.net/**', r => {
    urls.push(r.request().url());
    if (fail()) return r.abort();
    const id = Object.values(PACKS).find(p => r.request().url().includes(`@pack-${p.id}-`))!;
    return r.fulfill({body: readFileSync(path.resolve(__dirname, '..', id.dir, r.request().url().split('/').pop()!)), headers: {'access-control-allow-origin': '*'}});
  });
  return urls;
}
// installs the pack as the popup will, from jsDelivr stood in for here; the URLs asked for
async function installPack(context: BrowserContext, sw: Worker) {
  const urls = await routeCdn(context);
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${new URL(sw.url()).host}/popup.html`);
  expect(await popup.evaluate(id => chrome.runtime.sendMessage({type: 'ruby-captions:pack', op: 'install', id}), P.id)).toEqual({status: 'ready', rev: P.rev});
  return {urls, popup};
}

test('language pack: installed from the CDN, or built in', async ({context, sw}) => {
  const {urls, popup} = await installPack(context, sw);
  expect(urls).toEqual(built ? [] : P.files.map(f => `https://cdn.jsdelivr.net/gh/cuzic/ruby-captions@pack-${P.id}-${P.rev}/${P.dir}${f.name}`));
  const sha = await popup.evaluate(async ({id, built, names}) => Promise.all(names.map(async n => {
    const b = built ? await (await fetch(chrome.runtime.getURL(`packs/${id}/${n}`))).arrayBuffer()
      : Uint8Array.from(atob((await chrome.storage.local.get(`pack:${id}:${n}`))[`pack:${id}:${n}`] as string), c => c.charCodeAt(0));
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', b)), x => x.toString(16).padStart(2, '0')).join('');
  })), {id: P.id, built, names: P.files.map(f => f.name)});
  expect(sha).toEqual(P.files.map(f => f.sha256));
});

// settings.koHanja with a Korean second subtitle: its Sino-Korean words in hanja, checked against Netflix's Japanese subtitle (read, not shown);
// the kana stays the Hangul's. Without the pack built in, the line turns to hanja when the pack is installed while it is on screen.
test('Korean hanja: shown once the pack is there, in the form chosen, not when off', async ({context, page, sw}) => {
  await sw.evaluate(() => chrome.storage.local.set({settings: {second: {lang: 'ko', cc: false}, koHanja: true}}));
  await page.goto('https://www.netflix.com/watch/80000001');
  await at(page, 10.5);
  const hj = () => page.evaluate(() => [...document.querySelector('[data-ruby-captions]')!.shadowRoot!.querySelectorAll('.sub .hj')].map(e => `${(e as HTMLElement).lang}:${e.textContent}`));
  await expect.poll(() => inShadow(page, '.sub rt').then(e => e?.text), {timeout: 20_000}).toBe('ハッキョエソ');
  if (!built) { expect(await hj()).toEqual([]); await installPack(context, sw); }
  await expect.poll(hj, {timeout: 20_000}).toEqual(['ja:学校']);
  expect((await inShadow(page, '.sub'))!.text).toBe('学校에서ハッキョエソ 만나자マンナジャ');
  await sw.evaluate(() => chrome.storage.local.set({settings: {second: {lang: 'ko', cc: false}, koHanja: true, hanjaGlyph: 'hant'}}));
  await expect.poll(hj).toEqual(['zh-Hant:學校']);
  await sw.evaluate(() => chrome.storage.local.set({settings: {second: {lang: 'ko', cc: false}, koHanja: false}}));
  await expect.poll(hj).toEqual([]);
  expect((await inShadow(page, '.sub'))!.text).toContain('학교에서');
});

// settings.gloss with an English second subtitle: the meaning of a hard word under it, its kana still over it; with kana off too.
test('English meanings: under a hard word once the pack is there, with kana or without', async ({context, page, sw}) => {
  await routeCdn(context);
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${new URL(sw.url()).host}/popup.html`);
  const G = PACKS['gloss-en-ja']!;
  expect(await popup.evaluate(id => chrome.runtime.sendMessage({type: 'ruby-captions:pack', op: 'install', id}), G.id)).toEqual({status: 'ready', rev: G.rev});
  await sw.evaluate(() => chrome.storage.local.set({settings: {second: {lang: 'en', cc: false}, gloss: true, glossLevel: {en: 'b1'}}}));
  await page.goto('https://www.netflix.com/watch/80000001');
  await at(page, 12.5);
  await expect.poll(() => inShadow(page, '.sub .sw > .gl').then(e => e?.text), {timeout: 20_000}).toBe('悲劇');
  // the Japanese subtitle at that time (学校で会おう) does not say 悲劇, but tragedy has two senses at most: sure all the same
  await expect.poll(() => inShadow(page, '.sub .sw > .gl').then(e => e?.cls)).toBe('gl');
  expect((await inShadow(page, '.sub .sw > ruby > rt'))!.text).toMatch(/[ァ-ヶ]/);
  await page.locator('[data-ruby-captions]').screenshot({path: test.info().outputPath('gloss-kana.png')});
  await sw.evaluate(() => chrome.storage.local.set({settings: {second: {lang: 'en', cc: false}, gloss: true, glossLevel: {en: 'b1'}, kana: 'off'}}));
  await expect.poll(() => inShadow(page, '.sub').then(e => e?.text)).toBe('What a tragedy悲劇.');
  await page.locator('[data-ruby-captions]').screenshot({path: test.info().outputPath('gloss-plain.png')});
  await sw.evaluate(() => chrome.storage.local.set({settings: {second: {lang: 'en', cc: false}, gloss: false}}));
  await expect.poll(() => inShadow(page, '.sub .sw').then(e => e?.text ?? null)).toBe(null);
});

// The Japanese subtitle of the title says the word's meaning at that time: the sense it says, not paler.
test('English meanings: the Japanese subtitle at the same time confirms the sense', async ({context, page, sw}) => {
  await routeCdn(context);
  await context.route(CDN + 'ja.vtt', r => r.fulfill({contentType: 'text/vtt', body: JA + '\n4\n00:00:12.000 --> 00:00:14.000\nなんて悲劇だ\n'}));
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${new URL(sw.url()).host}/popup.html`);
  const G = PACKS['gloss-en-ja']!;
  expect(await popup.evaluate(id => chrome.runtime.sendMessage({type: 'ruby-captions:pack', op: 'install', id}), G.id)).toEqual({status: 'ready', rev: G.rev});
  await sw.evaluate(() => chrome.storage.local.set({settings: {second: {lang: 'en', cc: false}, gloss: true, glossLevel: {en: 'b1'}}}));
  await page.goto('https://www.netflix.com/watch/80000001');
  await at(page, 12.5);
  await expect.poll(() => inShadow(page, '.sub .sw > .gl').then(e => e && [e.text, e.cls]), {timeout: 20_000}).toEqual(['悲劇', 'gl']);
});

// The same for Korean: its own pack (gloss-ko-ja) and level; the meaning under the word with its kana, and under the kana-less word.
test('Korean meanings: under a hard word once its pack is there, with kana or without', async ({context, page, sw}) => {
  await routeCdn(context);
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${new URL(sw.url()).host}/popup.html`);
  const G = PACKS['gloss-ko-ja']!;
  expect(await popup.evaluate(id => chrome.runtime.sendMessage({type: 'ruby-captions:pack', op: 'install', id}), G.id)).toEqual({status: 'ready', rev: G.rev});
  await sw.evaluate(() => chrome.storage.local.set({settings: {second: {lang: 'ko', cc: false}, gloss: true, glossLevel: {ko: 'a2'}}}));
  await page.goto('https://www.netflix.com/watch/80000001');
  await at(page, 12.5);
  await expect.poll(() => page.evaluate(() => [...document.querySelector('[data-ruby-captions]')!.shadowRoot!.querySelectorAll('.sub .sw > .gl')].map(e => e.textContent)),
    {timeout: 20_000}).toEqual(['詐欺', '遭う']);
  expect((await inShadow(page, '.sub .sw > ruby > rt'))!.text).toBe('サギ');
  await page.locator('[data-ruby-captions]').screenshot({path: test.info().outputPath('gloss-ko.png')});
  await sw.evaluate(() => chrome.storage.local.set({settings: {second: {lang: 'ko', cc: false}, gloss: true, glossLevel: {ko: 'b2'}, kana: 'off'}}));
  await expect.poll(() => inShadow(page, '.sub').then(e => e?.text)).toBe('사기 당했어遭う?');
});

// The pack's line in the popup: the toggle downloads the pack; a failure offers a retry; the pack can be deleted (turning the feature off keeps it).
test('language pack line in the popup: download, failure and retry, delete', async ({context, sw}) => {
  test.skip(built, 'the pack is built in: nothing to download');
  let fail = true;
  await routeCdn(context, () => fail);
  await sw.evaluate(() => chrome.storage.local.set({settings: {second: {lang: 'ko', cc: false}}}));
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${new URL(sw.url()).host}/popup.html`);
  const line = popup.locator('[data-pack="ko-hanja"]'), status = line.getByRole('status');
  await expect(status).toHaveText('辞書（1.3 MB）は入っていません');
  await expect(line.getByRole('button')).toBeHidden(); // off: nothing to offer
  await expect(line.getByRole('link', {name: '出典'})).toHaveAttribute('href', '/licenses/ko.txt');
  await popup.locator('button[data-t=koHanja]').click();
  await expect(status).toHaveText('ダウンロードできませんでした');
  fail = false;
  await line.getByRole('button', {name: '再試行'}).click();
  await expect(status).toHaveText('辞書は準備できています');
  await popup.locator('button[data-t=koHanja]').click();
  await expect(status).toHaveText('辞書は準備できています');
  await line.getByRole('button', {name: '辞書を削除'}).click();
  await expect(status).toHaveText('辞書（1.3 MB）は入っていません');
  expect(Object.keys(await sw.evaluate(() => chrome.storage.local.get(null))).filter(k => k.startsWith('pack:'))).toEqual([]);
});

// The same line on the player's panel: its toggle downloads the pack (Saya and phones have no popup button).
test('language pack line on the panel: the toggle downloads the pack', async ({context, page, sw}) => {
  if (!built) await routeCdn(context);
  await sw.evaluate(() => chrome.storage.local.set({settings: {second: {lang: 'ko', cc: false}}}));
  await page.goto('https://www.netflix.com/watch/80000001');
  const status = () => inShadow(page, '.panel [data-pack="ko-hanja"] [role=status]').then(e => e?.text);
  await expect.poll(status, {timeout: 20_000}).toBe(built ? '辞書は拡張に入っています' : '辞書（1.3 MB）は入っていません');
  await pointer(page, '.panel button[data-t=koHanja]');
  await expect.poll(status, {timeout: 20_000}).toBe(built ? '辞書は拡張に入っています' : '辞書は準備できています');
  expect((await stored(sw)).koHanja).toBe(true);
});

// The Japanese pitch accent: the engine is the extension's ja.wasm, run in the content script; the dictionary is the pack ja-accent, from
// jsDelivr (stood in for) when the popup or the panel asks for it, or built in (RC_BUNDLE_PACKS=ja-accent pnpm build). Like ko-hanja, the
// content script never asks for it: the line is plain until the pack is there, and plain again as soon as it is deleted. The page sends a CSP
// without wasm-unsafe-eval, as a real site may: the content script's world keeps the extension's own.
test('Japanese second subtitle with jaAccent: the reading and the pitch line over it once the pack is there, plain when it is deleted', async ({context, page, sw}) => {
  const built = existsSync(path.join(EXT, 'packs/ja-accent')), J = PACKS['ja-accent']!, urls: string[] = [];
  await context.route('https://cdn.jsdelivr.net/**', r => {
    urls.push(r.request().url());
    return r.fulfill({body: readFileSync(path.resolve(__dirname, '..', J.dir, 'ja.bin')), headers: {'access-control-allow-origin': '*'}});
  });
  await context.route('https://www.netflix.com/**', r => r.fulfill({contentType: 'text/html', body: PAGE,
    headers: {'content-security-policy': "script-src 'self' 'unsafe-inline'; object-src 'none'"}}));
  await sw.evaluate(() => chrome.storage.local.set({settings: {second: {lang: 'ja', cc: false}, jaAccent: true}}));
  await page.goto('https://www.netflix.com/watch/80000001');
  await at(page, 1.5);
  const rts = () => page.evaluate(() => document.querySelector('[data-ruby-captions]')!.shadowRoot!.querySelectorAll('.sub rt').length);
  const pack = (op: string) => popup!.evaluate(op => chrome.runtime.sendMessage({type: 'ruby-captions:pack', op, id: 'ja-accent'}), op);
  let popup: Page | undefined;
  if (!built) {
    await expect.poll(() => inShadow(page, '.sub').then(e => e?.text), {timeout: 20_000}).toBe('駅に行くところだ');
    expect(await rts()).toBe(0);
    expect(urls).toEqual([]); // jaAccent on and no pack: nothing asked for
    popup = await context.newPage();
    await popup.goto(`chrome-extension://${new URL(sw.url()).host}/popup.html`);
    expect(await pack('install')).toEqual({status: 'ready', rev: J.rev});
  }
  // 駅に行くところだ: エꜜキニ イꜛク トꜛコロダ (h: a line over the mora, f: the downstep after it; 駅's kana is narrowed into a .sq)
  const moras = () => page.evaluate(() => [...document.querySelector('[data-ruby-captions]')!.shadowRoot!.querySelectorAll('.sub rt')]
    .map(rt => [...rt.querySelectorAll('.m')].map(m => m.textContent + (m.classList.contains('h') ? '^' : '') + (m.classList.contains('f') ? 'v' : '')).join('')).join(' '));
  await expect.poll(moras, {timeout: 30_000}).toBe('エ^vキ ニ イク^ トコ^ロ^ ダ^');
  expect(await page.evaluate(() => [...document.querySelector('[data-ruby-captions]')!.shadowRoot!.querySelectorAll('.sub ruby .b')].map(b => b.textContent).join('|'))).toBe('駅|に|行く|ところ|だ');
  // the line is drawn: a border over a high mora, none over a low one
  expect(await page.evaluate(() => [...document.querySelector('[data-ruby-captions]')!.shadowRoot!.querySelectorAll('.sub rt .m')].slice(0, 2)
    .map(m => getComputedStyle(m).borderTopColor !== 'rgba(0, 0, 0, 0)'))).toEqual([true, false]);
  expect(urls).toEqual(built ? [] : [`https://cdn.jsdelivr.net/gh/cuzic/ruby-captions@pack-ja-accent-${J.rev}/assets/ja/ja.bin`]);
  await pointer(page, '.spd');
  expect((await inShadow(page, 'button[data-t=jaAccent]'))!.display).not.toBe('none');
  expect((await inShadow(page, '.pack[data-pack=ja-accent] [role=status]'))!.text).toBe(built ? '辞書は拡張に入っています' : '辞書は準備できています');
  if (built) return;
  await pack('remove'); // jaAccent still on: the line turns plain on screen, and the pack is not asked for again
  await expect.poll(rts).toBe(0);
  expect((await inShadow(page, '.sub'))!.text).toBe('駅に行くところだ');
  await page.waitForTimeout(1000);
  expect(urls).toHaveLength(1);
});

test('Japanese second subtitle, jaAccent off (the default): plain, nothing downloaded', async ({context, page, sw}) => {
  const urls: string[] = [];
  await context.route('https://cdn.jsdelivr.net/**', r => { urls.push(r.request().url()); return r.abort(); });
  await sw.evaluate(() => chrome.storage.local.set({settings: {second: {lang: 'ja', cc: false}}}));
  await page.goto('https://www.netflix.com/watch/80000001');
  await at(page, 1.5);
  await expect.poll(() => inShadow(page, '.sub').then(e => e?.text), {timeout: 20_000}).toBe('駅に行くところだ');
  expect(await page.evaluate(() => document.querySelector('[data-ruby-captions]')!.shadowRoot!.querySelectorAll('.sub rt').length)).toBe(0);
  expect(urls).toEqual([]);
  expect(await sw.evaluate(async () => (await chrome.storage.local.get('packs')).packs ?? null)).toBeNull();
});
