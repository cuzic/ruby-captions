// Kana needs the kana font, and for English the pronunciation dictionary (assets/en/en.bin) and the basic word list, for German the IPA dictionary:
// ensureEn / ensureKo / ensureDe (called from langs.ts) ready what a language needs.
import {OVERRIDES, type Dict} from 'en-kana';
import {SEG, decodeDictSliced} from './en-dict';
import {parseDeData, type DeData} from './de';
import {parseArData, type ArData} from './ar';
import {parseIdData, type IdData} from './id';
import {parseThData, type ThData} from './th';
import {parseFrData, type FrData} from './fr';
import {parsePtData, type PtData} from './pt';
import {parseZhData, type ZhData} from './zh';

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
    apply(); dict = d; if (!shown) onLoad(); // once shown, no second redraw (it could land mid-swipe): the rare words show from the next line
  }).catch(e => console.debug('ruby-captions: dictionary', e));
  fetch(chrome.runtime.getURL('ngsl.txt')).then(r => r.text())
    .then(t => { ranks = new Map(t.trim().split('\n').flatMap((line, i) => line.split(' ').map(w => [w, i + 1] as const))); onLoad(); },
      e => console.debug('ruby-captions: ngsl', e));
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
  fetch(chrome.runtime.getURL('de.txt')).then(r => r.text())
    .then(t => { de = parseDeData(t); onLoad(); }, e => console.debug('ruby-captions: de.txt', e));
}

export function ensureFr(onLoad: () => void) {
  addFont();
  if (started.has('fr')) return;
  started.add('fr');
  fetch(chrome.runtime.getURL('fr.txt')).then(r => r.text())
    .then(t => { fr = parseFrData(t); onLoad(); }, e => console.debug('ruby-captions: fr.txt', e));
}

export function ensureAr(onLoad: () => void) {
  addFont();
  if (started.has('ar')) return;
  started.add('ar');
  fetch(chrome.runtime.getURL('ar.txt')).then(r => r.text())
    .then(t => { ar = parseArData(t); onLoad(); }, e => console.debug('ruby-captions: ar.txt', e));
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
  Promise.all(['th-words.txt', 'th-exc.tsv'].map(f => fetch(chrome.runtime.getURL(f)).then(r => r.text())))
    .then(([w, e]) => { th = parseThData(w!, e!); onLoad(); }, e => console.debug('ruby-captions: th data', e));
}

export function ensurePt(onLoad: () => void) {
  addFont();
  if (started.has('pt')) return;
  started.add('pt');
  fetch(chrome.runtime.getURL('pt.txt')).then(r => r.text())
    .then(t => { pt = parsePtData(t); onLoad(); }, e => console.debug('ruby-captions: pt.txt', e));
}

export function ensureZh(onLoad: () => void) { // the kana font is for the kana ruby (zhRuby); pinyin does not need it
  addFont();
  if (started.has('zh')) return;
  started.add('zh');
  fetch(chrome.runtime.getURL('zh.txt')).then(r => r.text())
    .then(t => { zh = parseZhData(t); onLoad(); }, e => console.debug('ruby-captions: zh.txt', e));
}

// @font-face is ignored inside a shadow root, so the font is declared on the page.
function addFont() {
  if (document.getElementById('ruby-captions-fonts')) return;
  const st = document.createElement('style');
  st.id = 'ruby-captions-fonts';
  st.textContent = `@font-face{font-family:RubyCaptionsKana;src:url(${chrome.runtime.getURL('fonts/kana-multi.woff2')}) format("woff2")}`;
  (document.head || document.documentElement).append(st);
}
