// Japanese: the reading over each word and the pitch line over its kana, mora by mora (pronpack's analyzer: a port of MeCab's search over
// NAIST-jdic, and Open JTalk's reading and accent rules through jpreprocess). The engine, ja.wasm (tools/ja-wasm.sh), is in the extension;
// its dictionary is the language pack ja-accent (lib/packs/). Both are loaded only when a Japanese subtitle is shown with jaAccent on.
import init, {initSync, JaAnalyzer} from './ja-wasm.js';
import {read, type PackStates} from './packs/store';
import {askPack} from './packs/ui';

export interface JaWord {surface: string; kana: string; phrase: number; mora_start: number; mora_count: number; high: string; undecided: boolean}
export interface JaPhrase {moras: string[]; high: string; accent: number; undecided: boolean}
export interface JaAnalysis {words: JaWord[]; phrases: JaPhrase[]}
// fall: the downstep is after this mora (the last high one before a low one, or the nucleus on a phrase's last mora)
export interface Mora {kana: string; high: boolean; fall: boolean}
// A piece of a line: text as it is (punctuation, spaces, what the analyzer skips), or a word as the line writes it with its moras.
// undecided: dictionaries and speech disagree on its accent type; the analyzer gives it its rise and no fall.
export type JaPiece = string | {text: string; moras: Mora[]; undecided: boolean};

const moras = (w: JaWord, a: JaAnalysis): Mora[] => {
  const p = a.phrases[w.phrase]!, n = p.moras.length;
  return Array.from({length: w.mora_count}, (_, k) => {
    const j = w.mora_start + k, high = p.high[j] === 'H';
    return {kana: p.moras[j]!, high, fall: high && (j + 1 < n ? p.high[j + 1] === 'L' : !p.undecided && p.accent === n)};
  });
};

/** The line in pieces: each analyzed word found again in the line (the analyzer writes some text its own way: OK as ＯＫ, 3 as 三, so they
 *  are compared in NFKC, and a word not found takes the text up to the next one that is). */
export function jaPieces(line: string, a: JaAnalysis): JaPiece[] {
  let norm = '';
  const at: number[] = []; // at[i]: where norm's unit i comes from in the line
  for (let i = 0; i < line.length;) {
    const c = String.fromCodePoint(line.codePointAt(i)!), n = c.normalize('NFKC');
    for (let k = 0; k < n.length; k++) at.push(i);
    norm += n;
    i += c.length;
  }
  at.push(line.length);
  const out: JaPiece[] = [];
  let pos = 0, npos = 0, pend: JaWord[] = [];
  const word = (text: string, ws: JaWord[]) => out.push({text, moras: ws.flatMap(w => moras(w, a)), undecided: ws.some(w => w.undecided)});
  const gap = (end: number) => {
    const t = line.slice(pos, end);
    if (pend.length && t) word(t, pend); else if (t) out.push(t);
    pend = [];
  };
  for (const w of a.words) {
    const s = w.surface.normalize('NFKC'), j = s ? norm.indexOf(s, npos) : -1;
    if (j < 0) { pend.push(w); continue; }
    gap(at[j]!);
    pos = at[j + s.length]!;
    npos = j + s.length;
    word(line.slice(at[j]!, pos), [w]);
  }
  gap(line.length);
  return out;
}

/** The analyzer over a dictionary (ja.bin), the engine already initialised; each line's analysis is kept for the next time it is drawn. */
export function jaAnalyzer(dict: Uint8Array): (text: string) => JaAnalysis {
  const an = JaAnalyzer.open(dict), seen = new Map<string, JaAnalysis>();
  return t => {
    let r = seen.get(t);
    if (!r) { if (seen.size > 5000) seen.clear(); seen.set(t, r = JSON.parse(an.analyze(t)) as JaAnalysis); }
    return r;
  };
}
/** For the tests (node): the engine from its bytes. */
export const initJaSync = (wasm: Uint8Array) => initSync({module: wasm});

export let jaAnalyze: ((text: string) => JaAnalysis) | null = null;
let busy = false, waiting = false;
/** Loads the engine and the dictionary once (then onLoad). When the pack is not there it is asked for if nothing is under way (a failed
 *  download waits for its retry in the settings), and loaded when its state turns ready. */
export function ensureJa(onLoad: () => void) {
  if (jaAnalyze || busy) return;
  busy = true;
  const t0 = performance.now();
  Promise.all([read('ja-accent', 'ja.bin'), init({module_or_path: chrome.runtime.getURL('ja.wasm')})]).then(([dict]) => {
    jaAnalyze = jaAnalyzer(dict);
    console.debug(`ruby-captions: ja ready in ${Math.round(performance.now() - t0)} ms`);
    onLoad();
  }, async e => {
    if (!/not installed/.test(String(e))) { console.debug('ruby-captions: ja', e); return; } // the engine failed: not again on this page
    busy = false;
    if (!((await chrome.storage.local.get('packs')).packs as PackStates | undefined)?.['ja-accent']) askPack('install', 'ja-accent');
    if (waiting) return;
    waiting = true;
    chrome.storage.onChanged.addListener(function ready(ch, area) {
      if (area !== 'local' || (ch.packs?.newValue as PackStates | undefined)?.['ja-accent']?.status !== 'ready') return;
      chrome.storage.onChanged.removeListener(ready);
      waiting = false;
      ensureJa(onLoad);
    });
  });
}
