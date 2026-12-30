// What a subtitle can ask of a dictionary. A dictionary is read in full every time (its coder learns from every word) but only the entries a subtitle
// can look up are kept (lib/kana.ts): the memory is the subtitle's, not the dictionary's. Each predicate says "is this key kept?" and is a SUPERSET of the
// keys the language's lookup tries: a key missing here is a word with no kana. test/wanted.test.ts reads every language both ways and compares the lines.
import type {Cue} from './vtt';
import {arKeys, normSp as arNorm} from './ar';

/** The text of every line of the cues. */
export const textsOf = (cues: Cue[]): string[] => cues.flatMap(c => c.lines.map(l => l.map(s => s.text ?? s.base).join('')));

/** English (and NGSL): lower-case words of letters and '; the lookup is dict.get(word.toLowerCase()). */
export function enWanted(texts: string[]): (w: string) => boolean {
  const set = new Set<string>();
  for (const t of texts) for (const m of t.replace(/\u2019/g, "'").matchAll(/[A-Za-z']+/g)) {
    const w = m[0].toLowerCase();
    set.add(w);
    const bare = w.replace(/^'+|'+$/g, ''); // a quote mark around a word
    if (bare) set.add(bare);
  }
  return w => set.has(w);
}

/** German, French, Portuguese: the table of exceptions is asked for the word as written, in lower case and capitalised (the model trie is kept whole). */
export function lettersWanted(texts: string[]): (w: string) => boolean {
  const set = new Set<string>();
  const add = (p: string) => { set.add(p); const l = p.toLowerCase(); set.add(l); set.add(p[0]!.toUpperCase() + p.slice(1).toLowerCase()); set.add(p[0]!.toUpperCase() + p.slice(1)); };
  for (const t of texts) {
    for (const m of t.matchAll(/[\p{L}\p{M}]+(?:['\u2019-][\p{L}\p{M}]+)*/gu)) {
      add(m[0]);
      if (/['\u2019-]/.test(m[0])) {
        add(m[0].replace(/\u2019/g, "'"));
        for (const p of m[0].split(/['\u2019-]/)) if (p) add(p);
      }
    }
  }
  return w => set.has(w);
}

/** Chinese, Thai: a word is a stretch of a run of the script; every substring up to `cap` letters is kept in a set, a longer word is searched for in the runs. */
export function substringsWanted(texts: string[], runRe: RegExp, cap: number): (w: string) => boolean {
  const runs = new Set<string>();
  for (const t of texts) for (const m of t.matchAll(runRe)) runs.add(m[0]);
  const set = new Set<string>();
  for (const r of runs) for (let i = 0; i < r.length; i++) for (let n = 1; n <= cap && i + n <= r.length; n++) set.add(r.slice(i, i + n));
  const joined = [...runs].join('\n');
  return w => w.length <= cap ? set.has(w) : joined.includes(w);
}
export const thWanted = (texts: string[]) => substringsWanted(texts, /[\u0E00-\u0E7F]+/g, 16);

/** Korean hanja (lib/ko-hanja/): a stretch of a run of Hangul, and that stretch less its last syllable + 하다 (위해 asks for 위하다). */
export function koWanted(texts: string[]): (w: string) => boolean {
  const sub = substringsWanted(texts, /[가-힣]+/g, 8);
  return w => /^[가-힣]+$/.test(w) && (sub(w) || w.endsWith('하다') && sub(w.slice(0, -2))); // krdict's phrases (with spaces) are never looked up
}

/** Arabic: the word (marks off), each stem arLookup tries, and every spelling that normalizes (hamza and alif maqsura) to one of them. */
export function arWanted(texts: string[]): (w: string) => boolean {
  const exact = new Set<string>(), norm = new Set<string>();
  for (const t of texts) for (const m of t.matchAll(/[\u0621-\u065F\u0670]+/g)) for (const k of arKeys(m[0])) { exact.add(k.key); norm.add(k.norm); }
  return w => exact.has(w) || norm.has(arNorm(w));
}
