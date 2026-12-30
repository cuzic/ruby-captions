// Korean hanja on screen: the Japanese subtitle read for it, every cue converted once both are in, koLines showing the hanja in the form chosen
// with the Hangul's kana, and the Hangul as before without the pack or the setting.
import {test, vi} from 'vitest';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseHTML} from 'linkedom';
import * as Kana from '../lib/kana';
import * as Source from '../lib/source';
import {LANGS} from '../lib/langs';
import {PACKS} from '../lib/packs/catalog';
import {fileKey, toB64} from '../lib/packs/store';
import {cueLines} from '../lib/render';
import {DEFAULTS, type Settings} from '../lib/settings';
import {parseVtt} from '../lib/vtt';

Object.assign(globalThis, {document: parseHTML('<html><body></body></html>').document});
const P = PACKS['ko-hanja']!;
let stored: Record<string, unknown> = {};
vi.stubGlobal('chrome', {storage: {local: {get: async (ks: string[]) => Object.fromEntries(ks.filter(k => k in stored).map(k => [k, stored[k]]))}}});
const install = () => { stored = {packs: {[P.id]: {status: 'ready', rev: P.rev}}}; for (const f of P.files) stored[fileKey(P.id, f.name)] = toB64(readFileSync(P.dir + f.name)); };

const vtt = (t: string) => parseVtt('WEBVTT\n\n' + t);
const ko = vtt('00:00:01.000 --> 00:00:03.000\n학교에서 만나자\n- 사기 당했어?');
const ja = vtt('00:00:01.000 --> 00:00:03.000\n学校で会おう。 詐欺に遭ったの？');
const KO = LANGS.find(l => l.code === 'ko')!;
const s = (over: Partial<Settings>): Settings => ({...DEFAULTS, second: {lang: 'ko', cc: false}, koHanja: true, ...over});
// each line: the bases with the hanja's lang in brackets, and the kana
const shown = (over: Partial<Settings>) => KO.lines(ko[0]!, s(over))!.map(div => [...div.querySelectorAll('ruby')].map(r =>
  [...r.firstChild!.childNodes].map(n => (n as HTMLElement).lang ? `[${(n as HTMLElement).lang}:${n.textContent}]` : n.textContent).join('') + '/' + r.querySelector('rt')!.textContent).join(' '));

test('without the pack the Hangul stays; once it is installed, the same cues are converted', async () => {
  let loads = 0;
  await Kana.ensureKoHanja(() => loads++, ko, ja);
  assert.equal(Kana.hanja, null);
  assert.deepEqual(shown({}), ['학교에서/ハッキョエソ 만나자/マンナジャ', '사기/サギ 당했어/タンヘッソ']);
  install();
  await Kana.ensureKoHanja(() => loads++, ko, ja); // the same cues again: tried again (content.ts does so when the packs change)
  assert.equal(loads, 1);
  assert.deepEqual(shown({}), ['[ja:学校]에서/ハッキョエソ 만나자/マンナジャ', '[ja:詐欺]/サギ [ja:当]했어/タンヘッソ']);
  assert.deepEqual(shown({hanjaGlyph: 'hans'}), ['[zh-Hans:学校]에서/ハッキョエソ 만나자/マンナジャ', '[zh-Hans:诈欺]/サギ [zh-Hans:当]했어/タンヘッソ']);
  assert.deepEqual(shown({hanjaGlyph: 'hant'})[1], '[zh-Hant:詐欺]/サギ [zh-Hant:當]했어/タンヘッソ');
  assert.deepEqual(shown({koHanja: false}), ['학교에서/ハッキョエソ 만나자/マンナジャ', '사기/サギ 당했어/タンヘッソ']);
  // kana off: the hanja still, with no ruby (cueLines gets no kana language then)
  const flat = (n: Node): string => (n as HTMLElement).lang ? `[${(n as HTMLElement).lang}:${n.textContent}]` : n.childNodes.length ? [...n.childNodes].map(flat).join('') : n.textContent!;
  const bare = (over: Partial<Settings>) => cueLines(ko[0]!, s({kana: 'off', ...over}), null).map(div => { assert.equal(div.querySelector('ruby'), null); return flat(div); });
  assert.deepEqual(bare({}), ['[ja:学校]에서 만나자', '- [ja:詐欺] [ja:当]했어?']);
  assert.deepEqual(bare({koHanja: false}), ['학교에서 만나자', '- 사기 당했어?']);
  await Kana.ensureKoHanja(() => loads++, ko, []); // no Japanese subtitle (or the setting off): no hanja, the data dropped
  assert.equal(Kana.hanja, null);
  assert.deepEqual(shown({})[0], '학교에서/ハッキョエソ 만나자/マンナジャ');
});

test('the Japanese subtitle is read for the hanja of a Korean second subtitle once the pack is there, not for another language', async () => {
  const urls: string[] = [];
  vi.stubGlobal('fetch', async (u: string) => { urls.push(u); return new Response('WEBVTT\n\n00:00:01.000 --> 00:00:02.000\n学校'); });
  Source.tracksByMovie.set('1', Source.cleanTracks([{lang: 'ja', urls: ['https://a.oca.nflxvideo.net/ja']}, {lang: 'ko', urls: ['https://a.oca.nflxvideo.net/ko']}]));
  for (const [over, pack, n] of [[{second: {lang: 'en', cc: false}}, true, 0], [{koHanja: false}, true, 0], [{}, false, 0], [{kana: 'off'}, true, 1]] as const) {
    Source.reset();
    const c = await Source.loadJa('1', s(over), false, pack);
    assert.equal(c?.length ?? 0, n, JSON.stringify([over, pack]));
  }
  assert.deepEqual(urls, ['https://a.oca.nflxvideo.net/ja']);
});
