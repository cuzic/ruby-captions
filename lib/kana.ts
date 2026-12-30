// Kana needs the kana font and, per language, its dictionary (a packed assets/**/*.bin read in slices of 15 ms, lib/dict/):
// ensureEn / ensureKo / ensureDe (called from langs.ts) ready what a language needs.
import {pua} from './pua';
import {touching} from './touching';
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
import {decodeZhSliced} from './dict/zh-codec';

export let dict: Dict | null = null; // CMUdict (222 KB packed, lib/en-dict.ts); set once its most frequent words are read, the rest follows
export let ranks: Map<string, number> | null = null; // basic words (NGSL): word form -> rank of its lemma, 1 = most frequent
export let de: DeData | null = null; // German: what the spelling rules say wrong, and compound parts (Wiktionary)
export let fr: FrData | null = null; // French: the IPA model (Wiktionary)
export let ar: ArData | null = null; // Arabic: spelling -> IPA table (Wiktionary)
export let idE: IdData | null = null; // Indonesian: the words whose e is read e/ɛ, not ə (WikiPron)
export let th: ThData | null = null; // Thai: the words to cut at and the exception table (ICU, WikiPron)
export let pt: PtData | null = null; // Portuguese: the IPA model (Wiktionary)
export let zh: ZhData | null = null; // Chinese: words and pinyin (CC-CEDICT)
const started = new Set<string>();
const bin = (file: string) => fetch(chrome.runtime.getURL(file)).then(r => r.arrayBuffer()).then(b => new Uint8Array(b));

// onLoad: after each file arrives (things drawn without it need drawing again). Each readies its data once.
export function ensureEn(onLoad: () => void) {
  addFont();
  if (started.has('en')) return;
  started.add('en');
  // read in slices of 15 ms so the page keeps running; the first SEG words (the frequent ones) come first: they are drawn at once, a word not read yet has no ruby
  fetch(chrome.runtime.getURL('en.bin')).then(r => r.arrayBuffer()).then(async b => {
    const d: Dict = new Map(), apply = () => { for (const [w, a] of Object.entries(OVERRIDES)) d.set(w, a.split(' ')); };
    let shown = false;
    await decodeDictSliced(new Uint8Array(b), d, 15, () => { if (!shown && d.size >= SEG) { shown = true; apply(); dict = d; onLoad(); } });
    apply(); dict = d;
    // the lines drawn when the first SEG words were in have no ruby on the rarer words (hanger): draw them once more now, but not in the middle of
    // a swipe (a redraw replaces the element under the finger and the swipe is lost): after the finger is up
    if (!shown) onLoad(); else touching.whenIdle(onLoad);
  }).catch(e => console.debug('ruby-captions: dictionary', e));
  bin('ngsl.bin').then(b => decodeNgslSliced(b, 15)).then(m => { ranks = m; onLoad(); }, e => console.debug('ruby-captions: ngsl', e));
}

export function ensureKo() { addFont(); } // no data file
export const ensureIt = ensureKo; // Italian by rules, no data either
export const ensureHi = ensureKo; // Hindi by rules, no data either
export const ensureEs = ensureKo; // Spanish by rules, no data either
export const ensureVi = ensureKo; // Vietnamese by rules, no data either (the font draws the tone lines)

export function ensureDe(onLoad: () => void) {
  addFont();
  if (started.has('de')) return;
  started.add('de');
  bin('de.bin').then(b => decodeModelSliced(b, 15)).then(d => { de = d; onLoad(); }, e => console.debug('ruby-captions: de.bin', e));
}

export function ensureFr(onLoad: () => void) {
  addFont();
  if (started.has('fr')) return;
  started.add('fr');
  bin('fr.bin').then(b => decodeModelSliced(b, 15)).then(d => { fr = d; onLoad(); }, e => console.debug('ruby-captions: fr.bin', e));
}

export function ensureAr(onLoad: () => void) {
  addFont();
  if (started.has('ar')) return;
  started.add('ar');
  bin('ar.bin').then(b => decodeArSliced(b, 15)).then(d => { ar = d; onLoad(); }, e => console.debug('ruby-captions: ar.bin', e));
}

export function ensureId(onLoad: () => void) {
  addFont();
  if (started.has('id')) return;
  started.add('id');
  fetch(chrome.runtime.getURL('id.txt')).then(r => r.text())
    .then(t => { idE = parseIdData(t); onLoad(); }, e => console.debug('ruby-captions: id.txt', e));
}

export function ensureTh(onLoad: () => void) {
  addFont();
  if (started.has('th')) return;
  started.add('th');
  bin('th.bin').then(b => decodeThSliced(b, 15)).then(d => { th = d; onLoad(); }, e => console.debug('ruby-captions: th.bin', e)); // (the cut needs every word: nothing is usable before the end)
}

export function ensurePt(onLoad: () => void) {
  addFont();
  if (started.has('pt')) return;
  started.add('pt');
  bin('pt.bin').then(b => decodeModelSliced(b, 15)).then(d => { pt = d; onLoad(); }, e => console.debug('ruby-captions: pt.bin', e));
}

export function ensureZh(onLoad: () => void) { // the kana font is for the kana ruby (zhRuby); pinyin does not need it
  addFont();
  if (started.has('zh')) return;
  started.add('zh');
  const d: ZhData = {words: new Map(), ranked: 0, max: 1}; // filled as it is read; used (zh = d) only when it is all there
  bin('zh.bin').then(b => decodeZhSliced(b, d, 15)).then(() => { zh = d; onLoad(); }, e => console.debug('ruby-captions: zh.bin', e));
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
