// Packs a language's text dictionary into a .bin (lib/dict/*-codec.ts read it; lib/kana.ts loads it) and checks it:
//   node tools/dict-pack.ts <lang>      lang: zh th de fr pt ar ngsl
// Reads the text under assets/ (the sources stay; the tools that make them are tools/zh-dict.ts, th-dict.ts, de-model.ts ...), writes
// assets/<dir>/<lang>.bin, reads it back and compares every entry (key, value, order) with what parseXxData gives for the text.
// One difference and nothing is written (exit 1). Run it again whenever a text changes: test/dict.test.ts fails on a stale .bin.
//   zh   assets/cedict/zh.txt                    -> zh.bin     (CC-CEDICT: words, pinyin, traditional forms)
//   th   assets/th/words.txt + exc.tsv           -> th.bin
//   de   assets/de-ipa/de.txt, fr, pt alike      -> de.bin, fr.bin, pt.bin  (the learned spelling -> IPA model)
//   ar   assets/ar/ar.txt                        -> ar.bin
//   ngsl assets/ngsl/ngsl.txt                    -> ngsl.bin
// The writer runs the very codec() the reader runs, with the answers given. What a codec cannot know it is told here: which letter makes
// which phones (hard EM, as tools/en-pack.ts does for English), the order of the lists.
import {readFileSync, writeFileSync} from 'node:fs';
import {CM} from '../lib/dict/cm.ts';
import * as zh from '../lib/dict/zh-codec.ts';
import * as th from '../lib/dict/th-codec.ts';
import * as ar from '../lib/dict/ar-codec.ts';
import * as ngsl from '../lib/dict/ngsl-codec.ts';
import * as model from '../lib/dict/model-codec.ts';
import {parseZhData, type ZhData} from '../lib/zh.ts';
import {parseThData, type ThData} from '../lib/th.ts';
import {parseArData, type ArData} from '../lib/ar.ts';
import {parseModel, type ModelData, type TrieNode} from '../lib/ipa-model.ts';
import {UNITS as DE_UNITS} from '../lib/de.ts';
import {UNITS as FR_UNITS} from '../lib/fr.ts';
import {UNITS as PT_UNITS} from '../lib/pt.ts';

export const LANGS = ['zh', 'th', 'de', 'fr', 'pt', 'ar', 'ngsl'] as const;
export type Lang = typeof LANGS[number];
const ROOT = new URL('..', import.meta.url).pathname;
const DIR: Record<Lang, string> = {zh: 'cedict', th: 'th', de: 'de-ipa', fr: 'fr-ipa', pt: 'pt-ipa', ar: 'ar', ngsl: 'ngsl'};
const UNITS: Record<string, string[]> = {de: DE_UNITS, fr: FR_UNITS, pt: PT_UNITS};
const read = (lang: Lang, file: string) => readFileSync(`${ROOT}assets/${DIR[lang]}/${file}`, 'utf8');
export const binPath = (lang: Lang) => `${ROOT}assets/${DIR[lang]}/${lang}.bin`;

// ---- which letter makes which phones: hard EM over "letter -> 0..MAXK phones", costs from counts. k2: the cost of two phones for a letter at first.
function align(items: {w: string; ph: number[]}[], k2: number): number[][][] {
  const MAXK = 3, ITER = 6;
  let cost = new Map<string, number>();
  const key = (w: string, i: number, ph: number[], j: number, k: number) => w[i] + ':' + ph.slice(j, j + k).join(',');
  const one = (w: string, ph: number[], iter: number): number[] => {
    const n = w.length, m = ph.length, INF = 1e18;
    const best = Array.from({length: n + 1}, () => new Float64Array(m + 1).fill(INF)), back = Array.from({length: n + 1}, () => new Int32Array(m + 1));
    best[0]![0] = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j <= m; j++) {
      const b = best[i]![j]!; if (b >= INF) continue;
      for (let k = 0; j + k <= m; k++) {
        const c = b + (iter === 0 ? (k === 1 ? 0 : k === 0 ? 2 : k === 2 ? k2 : 3 * k) + Math.abs((i + 1) / n - (j + k) / m) * 4 : cost.get(key(w, i, ph, j, k)) ?? 25) + (k > MAXK ? 50 * (k - MAXK) : 0);
        if (c < best[i + 1]![j + k]!) { best[i + 1]![j + k] = c; back[i + 1]![j + k] = k; }
      }
    }
    const ks: number[] = []; for (let i = n, j = m; i > 0; i--) { const k = back[i]![j]!; ks.unshift(k); j -= k; }
    return ks;
  };
  let al: number[][] = [];
  for (let iter = 0; iter < ITER; iter++) {
    al = items.map(x => one(x.w, x.ph, iter));
    const cnt = new Map<string, number>(), tot = new Map<string, number>();
    items.forEach((x, wi) => { let j = 0; al[wi]!.forEach((k, i) => { const k_ = key(x.w, i, x.ph, j, k), l = x.w[i]!; cnt.set(k_, (cnt.get(k_) ?? 0) + 1); tot.set(l, (tot.get(l) ?? 0) + 1); j += k; }); });
    cost = new Map([...cnt].map(([k, c]) => [k, -Math.log(c / tot.get(k[0]!)!)]));
  }
  return items.map((x, wi) => { let j = 0; return al[wi]!.map(k => x.ph.slice(j, j += k)); });
}

// ---- Chinese: the rows of zh.txt as parseZhData reads them
function zhRows(text: string) {
  const lines = text.split('\n');
  const [nChars, ranked] = /chars=(\d+) ranked=(\d+)/.exec(lines[0]!)!.slice(1).map(Number) as [number, number];
  const usual = new Map<string, string>(), usualTrad = new Map<string, string>();
  for (const l of lines.slice(1, nChars + 1)) { const [c, py, trad] = l.split('\t') as [string, string, string?]; usual.set(c, py); if (trad) usualTrad.set(c, trad); }
  const rows: {simp: string; trad: string; py: string}[] = [];
  for (let i = nChars + 1; i < lines.length; i++) {
    if (!lines[i]) { if (i !== lines.length - 1) throw new Error('an empty line inside: it takes a rank'); continue; }
    const [head, explicit] = lines[i]!.split('\t') as [string, string?];
    const bar = head.indexOf('|');
    const simp = bar < 0 ? head : head.slice(0, bar);
    rows.push({simp, trad: bar < 0 ? [...simp].map(c => usualTrad.get(c) ?? c).join('') : head.slice(bar + 1), py: explicit ?? [...simp].map(c => usual.get(c) ?? '').join('')});
  }
  return {ranked, rows};
}

/** The packed bytes of a language, from the text under assets/. */
export function encode(lang: Lang): Uint8Array {
  if (lang === 'zh') {
    const {ranked, rows} = zhRows(read('zh', 'zh.txt'));
    const abc = [...new Set(rows.flatMap(r => [...r.simp, ...r.trad]))].sort(), no = new Map(abc.map((c, i) => [c, i]));
    const given: zh.Given = {alpha: abc.map(zh.sortValue), ranked, rows: rows.map(r => {
      const key = r.simp || r.trad, k = [...key].map(c => no.get(c)!), py = r.py.match(/[a-z]+\d/g) ?? [];
      const t = r.simp && r.trad ? [...r.trad].map(c => no.get(c)!) : k;
      if (py.join('') !== r.py || py.length !== k.length || t.length !== k.length) throw new Error('not a syllable and a traditional char for each char: ' + key);
      return {k, t, py};
    })};
    if (new Set(given.rows.flatMap(r => r.py.map(s => s.slice(0, -1)))).size > 1000 || abc.length >= 1 << 14 || given.rows.some(r => r.k.length > 32 || r.py.some(s => s.length > 9))) throw new Error('more syllables, chars or a longer word than the codec was made for');
    const cm = new CM(undefined, zh.TB, zh.KINDS, zh.SELS, zh.DIRECT);
    for (const _ of zh.codec(cm, given)) ;
    return cm.finish();
  }
  if (lang === 'th') {
    const ref = parseThData(read('th', 'words.txt'), read('th', 'exc.tsv'));
    // the codec's list is every word sorted; the two files must be what such a list gives back (plain words sorted, then exceptions sorted)
    const list = [...ref.words].sort(), plain = list.filter(w => !ref.exc.has(w)), ex = [...ref.exc.keys()];
    if ([...ref.words].join() !== [...plain, ...ex.slice().sort()].join() || ex.join() !== ex.slice().sort().join()) throw new Error('the files are not sorted: the order of the Set would not come back');
    const abc = [...new Set(list.join(''))].sort(), no = new Map(abc.map((c, i) => [c, i]));
    const toks = [...new Set([...ref.exc.values()].flatMap(v => v.split(' ')))].sort(), tno = new Map(toks.map((t, i) => [t, i + 1]));
    if ([...ref.exc.values()].some(v => v.split(' ').some(t => !t))) throw new Error('a reading with two spaces');
    if (list.some(w => w.length > 60 || [...w].length !== w.length)) throw new Error('a longer word than the codec was made for');
    const items = [...ref.exc].map(([w, v]) => ({w, ph: v.split(' ').map(t => tno.get(t)!)}));
    const parts = align(items, 6), chOf = new Map(items.map((x, i) => [x.w, parts[i]!]));
    const given: th.Given = {alpha: abc.map(c => c.charCodeAt(0)), toks, rows: list.map(w => ({k: [...w].map(c => no.get(c)!), ch: chOf.get(w) ?? null}))};
    const cm = new CM(undefined, th.TB, th.KINDS, th.SELS);
    for (const _ of th.codec(cm, given)) ;
    return cm.finish();
  }
  if (lang === 'de' || lang === 'fr' || lang === 'pt') {
    const cm = new CM(undefined, model.TB, model.KINDS, model.SELS);
    const it = model.codec(cm, {m: parseModel(read(lang, `${lang}.txt`)), units: UNITS[lang]!});
    while (!it.next().done) ;
    return cm.finish();
  }
  if (lang === 'ar') {
    // the file must be what the codec can give back: lines `w TAB ipa [TAB ipa]`, no word twice, one blank line, single spaces
    const lines = read('ar', 'ar.txt').split('\n');
    if (lines.pop() !== '') throw new Error('no newline at the end');
    const blank = lines.indexOf('');
    if (blank < 0 || lines.indexOf('', blank + 1) >= 0) throw new Error('not exactly one blank line');
    const recs = lines.filter(l => l).map(l => { const f = l.split('\t'); if (f.length < 2 || f.length > 3 || f.some(x => !x || x.split(' ').some(t => !t))) throw new Error('line: ' + l); return {w: f[0]!, ipa: f[1]!, alt: f[2] ?? null}; });
    if (new Set(recs.map(r => r.w)).size !== recs.length) throw new Error('a word twice');
    if (recs.some(r => r.w.length > 30 || [...r.w].length !== r.w.length)) throw new Error('a longer word than the codec was made for');
    const abc = [...new Set(recs.map(r => r.w).join(''))].sort(), no = new Map(abc.map((c, i) => [c, i]));
    const toks = [...new Set(recs.flatMap(r => [r.ipa, r.alt ?? r.ipa]).flatMap(v => v.split(' ')))].sort(), tno = new Map(toks.map((t, i) => [t, i + 1]));
    const items = recs.flatMap(r => [{w: r.w, ph: r.ipa.split(' ').map(t => tno.get(t)!)}, ...(r.alt ? [{w: r.w, ph: r.alt.split(' ').map(t => tno.get(t)!)}] : [])]);
    const parts = align(items, 1.5);
    let xi = 0;
    const given: ar.Given = {main: blank, alpha: abc.map(c => c.charCodeAt(0)), toks, rows: recs.map(r => ({k: [...r.w].map(c => no.get(c)!), ch: parts[xi++]!, alt: r.alt ? parts[xi++]! : null}))};
    const cm = new CM(undefined, ar.TB, ar.KINDS, ar.SELS);
    for (const _ of ar.codec(cm, given)) ;
    return cm.finish();
  }
  const lines = read('ngsl', 'ngsl.txt').trim().split('\n').map(l => l.split(' '));
  if (lines.some(l => l.some(w => !/^[a-z'-]+$/.test(w) || w.length > 38))) throw new Error('a word the codec was not made for');
  const cm = new CM(undefined, ngsl.TB, ngsl.KINDS, ngsl.SELS);
  for (const _ of ngsl.codec(cm, lines)) ;
  return cm.finish();
}

// ---- reading back, whole or in slices, and the data the text itself gives
export type Data = ZhData | ThData | ArData | ModelData | Map<string, number>;
export function decode(lang: Lang, bin: Uint8Array): Data {
  return lang === 'zh' ? zh.decodeZh(bin) : lang === 'th' ? th.decodeTh(bin) : lang === 'ar' ? ar.decodeAr(bin) : lang === 'ngsl' ? ngsl.decodeNgsl(bin) : model.decodeModel(bin);
}
export async function decodeSliced(lang: Lang, bin: Uint8Array, ms: number, onPart?: () => void): Promise<Data> {
  if (lang === 'zh') { const d: ZhData = {words: new Map(), ranked: 0, max: 1}; await zh.decodeZhSliced(bin, d, ms, onPart); return d; }
  return lang === 'th' ? th.decodeThSliced(bin, ms, onPart) : lang === 'ar' ? ar.decodeArSliced(bin, ms, onPart) : lang === 'ngsl' ? ngsl.decodeNgslSliced(bin, ms, onPart) : model.decodeModelSliced(bin, ms, onPart);
}
/** What the text files give (parseXxData; for ngsl, the one-line map ensureEn built). */
export function parse(lang: Lang): Data {
  return lang === 'zh' ? parseZhData(read('zh', 'zh.txt')) : lang === 'th' ? parseThData(read('th', 'words.txt'), read('th', 'exc.tsv')) : lang === 'ar' ? parseArData(read('ar', 'ar.txt'))
    : lang === 'ngsl' ? ngsl.parseNgsl(read('ngsl', 'ngsl.txt')) : parseModel(read(lang, `${lang}.txt`));
}

/** Every difference between what a .bin gave and what the text gives: keys, values and their order, the fields; the first few are spelled out. */
export function compare(lang: Lang, got: Data, want: Data): {wrong: number; compared: number; first: string[]} {
  const first: string[] = []; let wrong = 0, compared = 0;
  const bad = (...a: unknown[]) => { if (wrong++ < 5) first.push(a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' ')); };
  const maps = (name: string, a: Map<string, unknown>, b: Map<string, unknown>, same: (x: any, y: any) => boolean) => {
    const x = [...a], y = [...b];
    if (x.length !== y.length) bad(name, 'size', x.length, y.length);
    for (let i = 0; i < Math.max(x.length, y.length); i++, compared++) if (x[i]?.[0] !== y[i]?.[0] || !same(x[i]?.[1], y[i]?.[1])) bad(name, i, x[i], y[i]);
    for (const [k, v] of b) if (!a.has(k) || !same(a.get(k), v)) bad(name, 'get', k);
  };
  if (Object.keys(got).join() !== Object.keys(want).join() && !(got instanceof Map)) bad('fields', Object.keys(got));
  if (lang === 'ngsl') maps('ngsl', got as Map<string, number>, want as Map<string, number>, (x, y) => x === y);
  else if (lang === 'ar') for (const f of ['ex', 'norm', 'art'] as const) maps(f, (got as ArData)[f], (want as ArData)[f], (x, y) => x === y);
  else if (lang === 'th') {
    const g = got as ThData, w = want as ThData;
    if (g.max !== w.max) bad('max', g.max, w.max);
    const a = [...g.words], b = [...w.words]; // the Set in its order
    if (a.length !== b.length) bad('words', a.length, b.length);
    for (let i = 0; i < Math.max(a.length, b.length); i++, compared++) if (a[i] !== b[i]) bad('word', i, a[i], b[i]);
    maps('exc', g.exc, w.exc, (x, y) => x === y);
  } else if (lang === 'zh') {
    const g = got as ZhData, w = want as ZhData;
    if (g.ranked !== w.ranked || g.max !== w.max) bad('ranked/max', g.ranked, w.ranked, g.max, w.max);
    const ida = new Map<object, number>(), idb = new Map<object, number>(); // an entry -> the place of its first key (keys sharing one entry stay sharing it)
    const a = [...g.words], b = [...w.words];
    if (a.length !== b.length) bad('size', a.length, b.length);
    for (let i = 0; i < Math.max(a.length, b.length); i++, compared++) {
      const x = a[i], y = b[i];
      if (!x || !y) { bad('missing', i); continue; }
      if (!ida.has(x[1])) ida.set(x[1], i);
      if (!idb.has(y[1])) idb.set(y[1], i);
      if (x[0] !== y[0] || x[1].rank !== y[1].rank || x[1].py !== y[1].py || ida.get(x[1]) !== idb.get(y[1]) || Object.keys(x[1]).join() !== 'rank,py') bad(i, x, y);
    }
    for (const [k, e] of w.words) { const x = g.words.get(k); if (!x || x.rank !== e.rank || x.py !== e.py) bad('get', k); }
  } else {
    const g = got as ModelData, w = want as ModelData;
    if (g.table.length !== w.table.length) bad('table length');
    for (let i = 0; i < Math.max(g.table.length, w.table.length); i++, compared++) if (g.table[i] !== w.table[i]) bad('table', i, g.table[i], w.table[i]);
    const walk = (a: TrieNode, b: TrieNode, path: string) => {
      compared++;
      if (a.c !== b.c) bad('chunk at', path, a.c, b.c);
      if (Object.keys(a).join() !== Object.keys(b).join()) bad('node fields at', path);
      if (!a.kids !== !b.kids) { bad('children at', path); return; }
      if (!a.kids || !b.kids) return;
      const ka = [...a.kids.keys()], kb = [...b.kids.keys()];
      if (ka.length !== kb.length || ka.some((k, i) => k !== kb[i])) { bad('children (or their order) at', path, ka.join(''), kb.join('')); return; }
      for (const k of ka) walk(a.kids.get(k)!, b.kids.get(k)!, path + k);
    };
    walk(g.tree, w.tree, '');
    maps('entries', g.ex, w.ex, (x, y) => x === y);
  }
  return {wrong, compared, first};
}

if (import.meta.main) {
  const lang = process.argv[2] as Lang;
  if (!LANGS.includes(lang)) { console.error(`usage: node tools/dict-pack.ts <${LANGS.join('|')}>`); process.exit(2); }
  const t0 = performance.now();
  const bin = encode(lang);
  const t1 = performance.now();
  const {wrong, compared, first} = compare(lang, decode(lang, bin), parse(lang));
  const t2 = performance.now();
  if (wrong) { console.error(`${lang}: ${wrong} differences, nothing written\n` + first.join('\n')); process.exit(1); }
  writeFileSync(binPath(lang), bin);
  console.log(`${lang}: ${compared} entries read back the same as the text gives; ${bin.length} bytes -> ${binPath(lang).slice(ROOT.length)} (packed in ${Math.round(t1 - t0)} ms, read back and compared in ${Math.round(t2 - t1)} ms)`);
}
