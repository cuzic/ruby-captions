// Language packs (lib/packs/): the catalog against assets/, installing with a stand-in fetch and storage (nothing goes to the network),
// reading, the packs built in.
import {readFileSync} from 'node:fs';
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import {catalog} from '../tools/pack';
import {PACKS} from '../lib/packs/catalog';
import {bases, install, refresh, remove, type Area} from '../lib/packs/install';
import {fileKey, read, stateOf, STALL_MS} from '../lib/packs/store';
import {packLine} from '../lib/packs/ui';
import {gunzipText, loadKoHanjaTexts} from '../lib/ko-hanja/data';
import {initJaSync, jaAnalyzer} from '../lib/ja';

const P = PACKS['ko-hanja']!;
const [CDN, RAW] = bases(P) as [string, string];
const file = (name: string) => new Uint8Array(readFileSync(P.dir + name));

const memory = (init: Record<string, unknown> = {}) => {
  const m = new Map(Object.entries(init));
  const area: Area = {
    async get(keys) { return Object.fromEntries([...m].filter(([k]) => keys === null || [keys].flat().includes(k))); },
    async set(items) { for (const [k, v] of Object.entries(items)) m.set(k, structuredClone(v)); },
    async remove(keys) { for (const k of [keys].flat()) m.delete(k); },
  };
  return {m, area};
};
// serve: what a URL answers (bytes, or an error to throw); by default every file from both places
const net = (serve: (url: string) => Uint8Array | Error | undefined = () => undefined) => {
  const urls: string[] = [];
  const fetch = (async (u: string) => {
    urls.push(u);
    const s = serve(u);
    if (s instanceof Error) throw s;
    const name = u.slice(u.lastIndexOf('/') + 1);
    return s ? new Response(s as BodyInit) : u.startsWith(CDN) || u.startsWith(RAW) ? new Response(file(name) as BodyInit) : new Response('', {status: 404});
  }) as typeof globalThis.fetch;
  return {urls, fetch};
};
const packKeys = (m: Map<string, unknown>) => [...m.keys()].filter(k => k.startsWith('pack:')).sort();
const all = P.files.map(f => fileKey(P.id, f.name)).sort();

let m: Map<string, unknown>, area: Area;
beforeEach(() => { ({m, area} = memory()); vi.stubGlobal('chrome', {storage: {local: area}}); });
afterEach(() => vi.unstubAllGlobals());

test('the catalog is what tools/pack.ts makes of assets/ (run it after changing a pack)', () => {
  expect(readFileSync('lib/packs/catalog.ts', 'utf8')).toBe(catalog());
  expect(CDN).toBe(`https://cdn.jsdelivr.net/gh/cuzic/ruby-captions@pack-ko-hanja-${P.rev}/assets/ko/`);
  expect(RAW).toBe(`https://raw.githubusercontent.com/cuzic/ruby-captions/pack-ko-hanja-${P.rev}/assets/ko/`);
});

test('install: from jsDelivr, checked, stored; read gives the bytes and the tables', async () => {
  await expect(read('ko-hanja', 'ko.tsv.gz')).rejects.toThrow('not installed');
  const n = net();
  expect(await install('ko-hanja', {area, fetch: n.fetch})).toEqual({status: 'ready', rev: P.rev});
  expect(n.urls).toEqual(P.files.map(f => CDN + f.name));
  expect(m.get('packs')).toEqual({'ko-hanja': {status: 'ready', rev: P.rev}});
  expect(await read('ko-hanja', 'freq.tsv.gz')).toEqual(file('freq.tsv.gz'));
  expect((await loadKoHanjaTexts()).hj).toBe(await gunzipText(file('hj.tsv.gz')));
  // there already: nothing fetched
  const again = net();
  await install('ko-hanja', {area, fetch: again.fetch});
  expect(again.urls).toEqual([]);
});

describe('a place that fails or sends other bytes', () => {
  const bad = file('freq.tsv.gz').slice(); bad[100] = bad[100]! ^ 1;
  test('jsDelivr down: raw.githubusercontent.com', async () => {
    const n = net(u => u.startsWith(CDN) ? new TypeError('Failed to fetch') : undefined);
    expect(await install('ko-hanja', {area, fetch: n.fetch})).toEqual({status: 'ready', rev: P.rev});
    expect(n.urls.filter(u => u.startsWith(RAW))).toHaveLength(P.files.length);
  });
  test('jsDelivr sends a file whose hash differs: that file from raw', async () => {
    const n = net(u => u === CDN + 'freq.tsv.gz' ? bad : undefined);
    expect(await install('ko-hanja', {area, fetch: n.fetch})).toEqual({status: 'ready', rev: P.rev});
    expect(n.urls.filter(u => u.startsWith(RAW))).toEqual([RAW + 'freq.tsv.gz']);
    expect(await read('ko-hanja', 'freq.tsv.gz')).toEqual(file('freq.tsv.gz'));
  });
  test('both send it, or a longer file: integrity, nothing stored', async () => {
    expect(await install('ko-hanja', {area, fetch: net(u => u.endsWith('freq.tsv.gz') ? bad : undefined).fetch})).toEqual({status: 'error', reason: 'integrity'});
    expect(await install('ko-hanja', {area, fetch: net(u => u.endsWith('freq.tsv.gz') ? new Uint8Array(P.files[2]!.bytes + 1) : undefined).fetch})).toEqual({status: 'error', reason: 'integrity'});
    expect(packKeys(m)).toEqual([]);
    expect(m.get('packs')).toEqual({'ko-hanja': {status: 'error', reason: 'integrity'}});
  });
  test('both down or 404: network; a retry then installs it', async () => {
    expect(await install('ko-hanja', {area, fetch: net(u => u.endsWith('hj.tsv.gz') ? new TypeError('Failed to fetch') : undefined).fetch})).toEqual({status: 'error', reason: 'network'});
    expect(await install('ko-hanja', {area, fetch: net(() => new Uint8Array()).fetch})).toEqual({status: 'error', reason: 'integrity'}); // an empty answer is not the file
    expect(await install('ko-hanja', {area, fetch: (async () => new Response('', {status: 404})) as typeof fetch})).toEqual({status: 'error', reason: 'network'});
    expect(await install('ko-hanja', {area, fetch: net().fetch})).toEqual({status: 'ready', rev: P.rev});
  });
  test('no storage room: storage', async () => {
    const full: Area = {...area, set: async items => { if (Object.keys(items).some(k => k.startsWith('pack:'))) throw new Error('QUOTA_BYTES quota exceeded'); return area.set(items); }};
    expect(await install('ko-hanja', {area: full, fetch: net().fetch})).toEqual({status: 'error', reason: 'storage'});
  });
});

test('progress: downloading with the bytes done, then ready', async () => {
  const seen: unknown[] = [];
  const spy: Area = {...area, set: async items => { if (items.packs) seen.push(structuredClone((items.packs as Record<string, unknown>)['ko-hanja'])); return area.set(items); }};
  let t = 0;
  await install('ko-hanja', {area: spy, fetch: net().fetch, now: () => (t += 1000)});
  const total = P.files.reduce((n, f) => n + f.bytes, 0);
  expect(seen[0]).toEqual({status: 'downloading', done: 0, total, at: 1000});
  expect(seen.filter(s => (s as {status: string} | undefined)?.status === 'downloading').length).toBeGreaterThan(P.files.length);
  expect(seen.slice(-2)).toEqual([undefined, {status: 'ready', rev: P.rev}]); // the state goes while the files are written
});

test('a download with no progress for a while was cut off: shown as failed, tried again from the start', async () => {
  const st = {status: 'downloading', done: 5, total: 10, at: 1000} as const;
  expect(stateOf(st, 1000 + STALL_MS)).toBe(st);
  expect(stateOf(st, 1001 + STALL_MS)).toEqual({status: 'error', reason: 'stopped'});
  ({m, area} = memory({packs: {'ko-hanja': st}}));
  expect(packLine('ko-hanja', m.get('packs') as never, true, true)).toEqual({text: 'ダウンロードが途中で止まりました', get: '再試行', del: false});
  expect(await install('ko-hanja', {area, fetch: net().fetch})).toEqual({status: 'ready', rev: P.rev}); // the worker that wrote it is gone: a new run
});

test('the pack\'s line in the popup and the panel', () => {
  const line = (st: unknown, on = true, online = true) => packLine('ko-hanja', st === undefined ? undefined : {'ko-hanja': st} as never, on, online);
  expect(line(undefined, false)).toEqual({text: '辞書（1.3 MB）は入っていません', get: null, del: false});
  expect(line(undefined)).toEqual({text: '辞書（1.3 MB）は入っていません', get: 'ダウンロード', del: false});
  expect(line({status: 'downloading', done: 640, total: 1000, at: Date.now()}).text).toBe('辞書をダウンロード中 64%');
  expect(line({status: 'ready', rev: P.rev}, false)).toEqual({text: '辞書は準備できています', get: null, del: true}); // off: kept, deleted on its own
  expect(line({status: 'error', reason: 'network'}, true, false)).toEqual({text: 'オフラインです', get: '再試行', del: false});
  expect(line({status: 'error', reason: 'integrity'}).get).toBe('再試行');
});

test('another rev: read refuses it; refresh fetches the new one and removes what the catalog no longer has', async () => {
  ({m, area} = memory({
    packs: {'ko-hanja': {status: 'ready', rev: 'old'}, gone: {status: 'ready', rev: 'x'}},
    [fileKey('ko-hanja', 'ko.tsv.gz')]: 'b2xk', [fileKey('ko-hanja', 'old.tsv.gz')]: 'b2xk', [fileKey('gone', 'a.bin')]: 'b2xk', settings: {kana: 'ipa'},
  }));
  vi.stubGlobal('chrome', {storage: {local: area}});
  await expect(read('ko-hanja', 'ko.tsv.gz')).rejects.toThrow('not installed');
  await refresh({area, fetch: net().fetch});
  expect(packKeys(m)).toEqual(all);
  expect(m.get('packs')).toEqual({'ko-hanja': {status: 'ready', rev: P.rev}});
  expect(m.get('settings')).toEqual({kana: 'ipa'});
  expect(await read('ko-hanja', 'ko.tsv.gz')).toEqual(file('ko.tsv.gz'));
});

test('refresh leaves a failed pack to its retry; remove takes a pack away', async () => {
  ({m, area} = memory({packs: {'ko-hanja': {status: 'error', reason: 'network'}}}));
  const n = net();
  await refresh({area, fetch: n.fetch});
  expect(n.urls).toEqual([]);
  await install('ko-hanja', {area, fetch: n.fetch});
  await remove('ko-hanja', area);
  expect(packKeys(m)).toEqual([]);
  expect(m.get('packs')).toEqual({});
});

test('built in (RC_BUNDLE_PACKS): read fetches the file in the extension; install downloads nothing', async () => {
  vi.stubGlobal('__RC_BUNDLE_PACKS__', 'ko-hanja');
  const n = net(u => u.startsWith('chrome-extension://') ? file(u.slice(u.lastIndexOf('/') + 1)) : undefined);
  vi.stubGlobal('fetch', n.fetch);
  vi.stubGlobal('chrome', {storage: {local: area}, runtime: {getURL: (p: string) => 'chrome-extension://id/' + p}});
  expect(await read('ko-hanja', 'chars.tsv.gz')).toEqual(file('chars.tsv.gz'));
  expect(n.urls).toEqual(['chrome-extension://id/packs/ko-hanja/chars.tsv.gz']);
  expect(await install('ko-hanja', {area, fetch: n.fetch})).toEqual({status: 'ready', rev: P.rev});
  expect(n.urls).toHaveLength(1);
  expect(packKeys(m)).toEqual([]);
});

describe('ja-accent: the Japanese dictionary (the engine reading it is in the extension, not in the pack)', () => {
  const J = PACKS['ja-accent']!, bin = new Uint8Array(readFileSync('assets/ja/ja.bin'));
  test('one file, a pronpack ja file of codec version 2 under assets/ja/; its licence is in the extension', () => {
    expect(J.files.map(f => f.name)).toEqual(['ja.bin']);
    expect(J.files[0]!.bytes).toBe(bin.length);
    expect(String.fromCharCode(...bin.subarray(0, 4))).toBe('PRPK');
    expect([bin[5], bin[6]]).toEqual([7, 2]); // kind ja, codec version 2
    expect(bases(J)).toEqual([`https://cdn.jsdelivr.net/gh/cuzic/ruby-captions@pack-ja-accent-${J.rev}/assets/ja/`,
      `https://raw.githubusercontent.com/cuzic/ruby-captions/pack-ja-accent-${J.rev}/assets/ja/`]);
    expect(J.license).toBe('licenses/ja.txt');
    expect(readFileSync('wxt.config.ts', 'utf8')).toContain("add('assets/ja/LICENSE.txt', 'licenses/ja.txt')");
    for (const who of ['Nara Institute of Science and Technology', 'The UniDic Consortium', 'Nagoya Institute of Technology', 'JPreprocess Team', 'MIT License'])
      expect(readFileSync('assets/ja/LICENSE.txt', 'utf8')).toContain(who);
  });
  test('installed from jsDelivr; what read gives opens in the engine', async () => {
    const urls: string[] = [];
    const fetch = (async (u: string) => { urls.push(u); return new Response(bin as BodyInit); }) as typeof globalThis.fetch;
    expect(await install('ja-accent', {area, fetch})).toEqual({status: 'ready', rev: J.rev});
    expect(urls).toEqual([bases(J)[0] + 'ja.bin']);
    const got = await read('ja-accent', 'ja.bin');
    expect(got).toEqual(bin);
    initJaSync(readFileSync('assets/ja/pronpack_ja.wasm'));
    expect(jaAnalyzer(got)('橋が').phrases[0]!.high).toBe('LHL');
  });
  test('the state the panel and the popup show, with a retry when it failed or was cut off', () => {
    const line = (st: unknown, on = true) => packLine('ja-accent', st === undefined ? undefined : {'ja-accent': st} as never, on, true);
    expect(line(undefined)).toEqual({text: '辞書（1.0 MB）は入っていません', get: 'ダウンロード', del: false});
    expect(line({status: 'downloading', done: Math.ceil(J.files[0]!.bytes / 2), total: J.files[0]!.bytes, at: Date.now()}).text).toBe('辞書をダウンロード中 50%');
    expect(line({status: 'downloading', done: 0, total: 1, at: 0}).get).toBe('再試行'); // cut off
    expect(line({status: 'error', reason: 'network'})).toEqual({text: 'ダウンロードできませんでした', get: '再試行', del: false});
    expect(line({status: 'ready', rev: J.rev}, false)).toEqual({text: '辞書は準備できています', get: null, del: true});
  });
});
