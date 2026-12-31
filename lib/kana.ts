// Kana needs the kana font and, per language, its dictionary (a packed assets/**/*.bin read in slices of 15 ms, lib/dict/):
// ensureEn / ensureKo / ensureDe (called from langs.ts) ready what a language needs.
import {pua} from './pua';
import {touching} from './touching';
import {arWanted, enWanted, koWanted, lettersWanted, textsOf, thWanted} from './wanted';
import type {Cue} from './vtt';
import {gunzipText, loadKoHanjaTexts, parseKoHanja, type KoHanjaData} from './ko-hanja/data';
import {jaAround, lemmasOf, parseGloss, titleSenses, type GlossDict, type JaAt} from './gloss';
import {read} from './packs/store';
import {convertCues, type HanjaCue} from './ko-hanja/convert';
import {OVERRIDES, type Dict} from 'en-kana';
import {SEG, decodeDictSliced} from './en-dict';
import type {DeData} from './de';
import type {ArData} from './ar';
import {parseIdData, type IdData} from './id';
import type {ThData} from './th';
import type {FrData} from './fr';
import type {PtData} from './pt';
import type {ZhData} from './zh';
import {decodeArSliced} from './dict/ar-codec';
import {decodeNgslSliced} from './dict/ngsl-codec';
import {decodeModelSliced} from './dict/model-codec';
import {decodeThSliced} from './dict/th-codec';
import {openZh2} from './dict/zh2';

export let dict: Dict | null = null; // CMUdict (222 KB packed, lib/en-dict.ts); set once its most frequent words are read, the rest follows
export let ranks: Map<string, number> | null = null; // basic words (NGSL): word form -> rank of its lemma, 1 = most frequent
export let de: DeData | null = null; // German: what the spelling rules say wrong, and compound parts (Wiktionary)
export let fr: FrData | null = null; // French: the IPA model (Wiktionary)
export let ar: ArData | null = null; // Arabic: spelling -> IPA table (Wiktionary)
export let idE: IdData | null = null; // Indonesian: the words whose e is read e/ɛ, not ə (WikiPron)
export let th: ThData | null = null; // Thai: the words to cut at and the exception table (ICU, WikiPron)
export let pt: PtData | null = null; // Portuguese: the IPA model (Wiktionary)
export let zh: ZhData | null = null; // Chinese: words and pinyin (CC-CEDICT)
const bin = (file: string) => fetch(chrome.runtime.getURL(file)).then(r => r.arrayBuffer()).then(b => new Uint8Array(b));

// A dictionary is read again for each subtitle and keeps only the entries that subtitle can look up (lib/wanted.ts): the compressed bytes are not kept,
// the Map is the subtitle's. A new subtitle (next episode, another title or language) throws the old Map away and reads it from the start; a reading
// that is overtaken by a newer one stops at its next slice. `texts` are the lines of the whole subtitle.
const readFor = new Map<string, string>(); // language -> what its data was read for
const gen = new Map<string, number>();
const STALE = new Error('stale');
const sig = (texts: string[]) => { let h = 5381; for (const t of texts) { for (let i = 0; i < t.length; i++) h = (Math.imul(h, 33) ^ t.charCodeAt(i)) >>> 0; h = (Math.imul(h, 33) ^ 10) >>> 0; } return `${texts.length}:${h}`; };
const FORGET: Record<string, () => void> = {
  en() { dict = null; ranks = null; }, de() { de = null; }, fr() { fr = null; }, pt() { pt = null; }, zh() { zh = null; }, ar() { ar = null; }, th() { th = null; },
};
/** Starts reading `code` for `texts`: false when it is read for these already (or there is nothing to read for); else the data of the other languages and of the
 *  old subtitle is dropped and `fresh()` tells whether this reading is still the newest. */
function begin(code: string, texts: string[]): (() => boolean) | false {
  const k = sig(texts);
  if (!texts.length || readFor.get(code) === k) return false;
  for (const [c, f] of Object.entries(FORGET)) if (c === code || readFor.has(c)) { f(); readFor.delete(c); }
  readFor.set(code, k);
  const n = (gen.get(code) ?? 0) + 1;
  gen.set(code, n);
  return () => gen.get(code) === n;
}
const guard = (fresh: () => boolean) => () => { if (!fresh()) throw STALE; };
const fail = (what: string) => (e: unknown) => { if (e !== STALE) console.debug('ruby-captions: ' + what, e); };

// onLoad: after each read (things drawn without it need drawing again).
export function ensureEn(onLoad: () => void, texts: string[]) {
  addFont();
  const fresh = begin('en', texts);
  if (!fresh) return;
  const alive = guard(fresh), want = enWanted(texts);
  // read in slices of 15 ms so the page keeps running; the first SEG words (the frequent ones) come first: they are drawn at once, a word not read yet has no ruby
  fetch(chrome.runtime.getURL('en.bin')).then(r => r.arrayBuffer()).then(async b => {
    const d: Dict = new Map(), apply = () => { for (const [w, a] of Object.entries(OVERRIDES)) d.set(w, a.split(' ')); };
    let shown = false;
    await decodeDictSliced(new Uint8Array(b), d, 15, read => { alive(); if (!shown && read >= SEG) { shown = true; apply(); dict = d; onLoad(); } }, want);
    alive(); apply(); dict = d;
    // the lines drawn when the first SEG words were in have no ruby on the rarer words (hanger): draw them once more now, but not in the middle of
    // a swipe (a redraw replaces the element under the finger and the swipe is lost): after the finger is up
    if (!shown) onLoad(); else touching.whenIdle(onLoad);
  }).catch(fail('dictionary'));
  bin('ngsl.bin').then(b => decodeNgslSliced(b, 15, alive, want)).then(m => { alive(); ranks = m; onLoad(); }, fail('ngsl'));
}

export function ensureKo() { addFont(); } // no data file

// Korean hanja (settings.koHanja): every cue converted when the Korean and Japanese subtitles are both in, kept by cue for koLines and the transcript
export let hanja: {d: KoHanjaData; at: WeakMap<Cue, HanjaCue>} | null = null;
let hanjaFor: [Cue[], Cue[]] = [[], []], hanjaGen = 0;
/** ko, ja: the cues (empty: no hanja, the data is dropped). Again with the same cues after a failure (the pack not installed yet) tries again. */
export function ensureKoHanja(onLoad: () => void, ko: Cue[], ja: Cue[]): Promise<void> {
  if (!ja.length) ko = [];
  if (hanjaFor[0] === ko && hanjaFor[1] === ja) return Promise.resolve();
  hanjaFor = [ko, ja]; hanja = null;
  const n = ++hanjaGen;
  if (!ko.length) return Promise.resolve();
  return (async () => {
    const d = await parseKoHanja(await loadKoHanjaTexts(), koWanted(textsOf(ko)), 15);
    if (n !== hanjaGen) return;
    const out = await convertCues(ko, {ja}, d);
    if (n !== hanjaGen) return;
    hanja = {d, at: new WeakMap(ko.map((c, i) => [c, out[i]!]))};
    onLoad();
  })().catch(e => { if (n === hanjaGen) hanjaFor = [[], []]; console.debug('ruby-captions: hanja', e); }); // no pack: the Hangul stays
}
// Meanings (settings.gloss): the pack gloss-<lang>-ja of the subtitle's language, only the lemmas its words can be, kept for render.ts;
// ja: each cue's Japanese lines (gloss.ts jaAround) when the title has a Japanese subtitle, to pick the sense with; most: the sense it picks most
// in the title for each word (titleSenses), for the lines it does not pick in, and the title's names (no meaning)
export let gloss: {lang: string; d: GlossDict; ja: WeakMap<Cue, JaAt> | null; most: Map<string, number>} | null = null;
let glossFor: [Cue[], Cue[]] = [[], []], glossGen = 0;
/** cues: the subtitle in `lang` (empty: no meanings, the data is dropped); ja: the Japanese one (empty: none). Again with the same cues after a
 * failure (the pack not installed yet) tries again. */
export function ensureGloss(onLoad: () => void, lang: string, cues: Cue[], ja: Cue[] = []): Promise<void> {
  if (glossFor[0] === cues && glossFor[1] === ja) return Promise.resolve();
  glossFor = [cues, ja]; gloss = null;
  const n = ++glossGen;
  if (!cues.length) return Promise.resolve();
  return (async () => {
    const lemmasOfWord = lemmasOf(lang), lemmas = new Set(textsOf(cues).flatMap(t => (t.match(/[\p{L}\p{M}'’]+/gu) ?? []).flatMap(lemmasOfWord)));
    // Chinese has no spaces between its words (render.ts cuts them with CC-CEDICT): the whole pack, about 20,000 rows
    const d = parseGloss(await gunzipText(await read(`gloss-${lang}-ja`, `${lang}-ja.tsv.gz`)), w => lang === 'zh' || lemmas.has(w));
    if (n !== glossGen) return;
    const at = ja.length ? jaAround(cues, ja) : null;
    gloss = {lang, d, ja: at, most: titleSenses(cues, d, lang, at)};
    onLoad();
  })().catch(e => { if (n === glossGen) glossFor = [[], []]; console.debug('ruby-captions: gloss', e); }); // no pack: no meanings
}
export const ensureIt = ensureKo; // Italian by rules, no data either
export const ensureHi = ensureKo; // Hindi by rules, no data either
export const ensureEs = ensureKo; // Spanish by rules, no data either
export const ensureVi = ensureKo; // Vietnamese by rules, no data either (the font draws the tone lines)

export function ensureDe(onLoad: () => void, texts: string[]) {
  addFont();
  const fresh = begin('de', texts);
  if (!fresh) return;
  const alive = guard(fresh);
  bin('de.bin').then(b => decodeModelSliced(b, 15, alive, lettersWanted(texts))).then(d => { alive(); de = d; onLoad(); }, fail('de'));
}

export function ensureFr(onLoad: () => void, texts: string[]) {
  addFont();
  const fresh = begin('fr', texts);
  if (!fresh) return;
  const alive = guard(fresh);
  bin('fr.bin').then(b => decodeModelSliced(b, 15, alive, lettersWanted(texts))).then(d => { alive(); fr = d; onLoad(); }, fail('fr'));
}

export function ensureAr(onLoad: () => void, texts: string[]) {
  addFont();
  const fresh = begin('ar', texts);
  if (!fresh) return;
  const alive = guard(fresh);
  bin('ar.bin').then(b => decodeArSliced(b, 15, alive, arWanted(texts))).then(d => { alive(); ar = d; onLoad(); }, fail('ar'));
}

let idStarted = false; // a 3 KB table, read once whatever the subtitle
export function ensureId(onLoad: () => void) {
  addFont();
  if (idStarted) return;
  idStarted = true;
  fetch(chrome.runtime.getURL('id.txt')).then(r => r.text())
    .then(t => { idE = parseIdData(t); onLoad(); }, e => console.debug('ruby-captions: id.txt', e));
}

export function ensureTh(onLoad: () => void, texts: string[]) {
  addFont();
  const fresh = begin('th', texts);
  if (!fresh) return;
  const alive = guard(fresh);
  bin('th.bin').then(b => decodeThSliced(b, 15, alive, thWanted(texts))).then(d => { alive(); th = d; onLoad(); }, fail('th'));
}

export function ensurePt(onLoad: () => void, texts: string[]) {
  addFont();
  const fresh = begin('pt', texts);
  if (!fresh) return;
  const alive = guard(fresh);
  bin('pt.bin').then(b => decodeModelSliced(b, 15, alive, lettersWanted(texts))).then(d => { alive(); pt = d; onLoad(); }, fail('pt'));
}

export function ensureZh(onLoad: () => void, texts: string[]) { // the kana font is for the kana ruby (zhRuby); pinyin does not need it
  addFont();
  const fresh = begin('zh', texts);
  if (!fresh) return;
  const alive = guard(fresh);
  // zh.bin is looked up without unpacking (a block is decoded when a word first touches it): opened in some 50 ms, nothing filtered
  bin('zh.bin').then(openZh2).then(d => { alive(); zh = d; onLoad(); }, fail('zh'));
}

// @font-face is ignored inside a shadow root, so the font is declared on the page.
function addFont() {
  if (document.getElementById('ruby-captions-fonts')) return;
  const st = document.createElement('style');
  st.id = 'ruby-captions-fonts';
  st.textContent = `@font-face{font-family:RubyCaptionsKana;src:url(${chrome.runtime.getURL('fonts/kana-multi.woff2')}) format("woff2")}`;
  (document.head || document.documentElement).append(st);
  // the en-kana small hiragana are private-use glyphs of this font: if it cannot load, show plain hiragana instead of tofu
  document.fonts.load('1em RubyCaptionsKana', '\uE100').then(f => { pua.ok = f.length > 0; }, () => { pua.ok = false; });
}
