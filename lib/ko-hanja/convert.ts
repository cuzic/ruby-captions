// Korean subtitle lines with their Sino-Korean words in hanja (학교에서 → 學校에서), as the spike's combo.ts does in the setup of the first release
// (K_C=0 K_CFORM=0 K_ZHTAB=0 K_HSKIP=2, ~/src/ko-hanja-spike/notes/combo.md): only with a Japanese subtitle; a homograph only when the Japanese
// subtitle shows which; no context words. The hanja are Korean ones (學, 醫); lib/ko-hanja/glyph.ts gives the forms to show.
import type {Cue} from '../vtt.ts';
import type {KoHanjaData} from './data.ts';
import {aCand, findNames, verbRank, type W} from './a.ts';
import {beforeKin, convertEojeol, inKatakana, isParticle, krSino, nativeReading, pickDict, pickJa, prepJa, type Ja, type Pick} from './b.ts';

/** Where a hanja came from: the Japanese subtitle has the word or its gloss, shares some of its hanja, or the dictionary had one reading only. */
export type HanjaHow = 'ja' | 'ja-part' | 'dict';
export interface HanjaChar {ch: string; how: HanjaHow}
/** One cue: lines[i][p] is the hanja for the char at p (UTF-16) of line i, undefined where the Hangul stays. */
export interface HanjaCue {lines: (HanjaChar | undefined)[][]}

const howOf = (p: Pick): HanjaHow => p.how === 'part' ? 'ja-part' : p.how === 'dict' ? 'dict' : 'ja';
type Out = {cs: string[]; how: (HanjaHow | undefined)[]}; // the eojeol's code points and where each hanja came from
const picked = (w: string, ps: {at: number; p: Pick}[]): Out => {
  const cs = [...w], how: (HanjaHow | undefined)[] = cs.map(() => undefined);
  for (const {at, p} of ps) [...p.han].forEach((c, k) => { if (cs[at + k] !== c) { cs[at + k] = c; how[at + k] = howOf(p); } }); // a mixed word's Hangul part (水道꼭지) stays
  return {cs, how};
};
const same = (w: string): Out => picked(w, []);

// the confirmed stretch made longer by a krdict word it starts (司會 → 司會者가, 美國 → 美國民이나), when a particle or nothing follows
function longer(d: KoHanjaData, b: string[], p: number, j: Pick): Pick {
  for (let m = b.length - p; m > j.n; m--) {
    const rest = b.slice(p + m).join('').replace(/[^가-힣]+$/, '');
    if (rest && !isParticle(rest)) continue;
    const cs = krSino(d, b.slice(p, p + m).join('')).filter(c => c.startsWith(j.han)); // krdict's words only (hanja.txt's 張弛 would cut 14장이야)
    if (cs.length === 1) return {n: m, han: cs[0]!, how: j.how};
  }
  return j;
}

// an eojeol A cannot cut (과학자고, 소유자군요): B's dictionary-only choice; not when the eojeol or the stretch reads as a native verb (어두워, 하지+않으면)
function bDict(d: KoHanjaData, w: string, ja: Ja): Out {
  if (verbRank(d, w.replace(/^[^가-힣]+|[^가-힣]+$/g, '')) < 9) return same(w);
  return picked(w, convertEojeol(w, (b, p, raw) => {
    const x = pickDict(d, b, p, ja, raw), sp = x && b.slice(p, p + x.n).join('');
    return x && !(p === 0 && (nativeReading(d, sp!) || verbRank(d, sp!) < 9)) ? x : undefined;
  }));
}

/** One line. `names`: findNames of the whole subtitle. Returns each eojeol's code points with the hanja put in. */
function convertWords(d: KoHanjaData, ws: string[], ja: Ja, names: Set<string>): Out[] {
  const aPath = (w: string, i: number): Out => {
    const m = w.match(/^([^가-힣]*)([가-힣]+)(.*)$/);
    if (!m) return same(w);
    const x: W = {w, lead: m[1]!, body: m[2]!, tail: m[3]!, next: ws[i + 1] ?? '', prev: ws[i - 1] ?? ''};
    const c = aCand(d, x, names);
    if (c === undefined) return bDict(d, w, ja);
    if (!c) return same(w);
    // 위해, 대해 (the stem of an "X 하다" + 해) are grammar words: not 大海
    if (/^(|서|서는|서도|선)$/.test(c.rest) && /[해했한할합]$/.test(c.stem) && d.krHan.get(c.stem.slice(0, -1) + '하다')?.gramRest) return same(w);
    if (inKatakana(c.stem, ja.s)) return same(w);
    if (d.krNative.has(c.stem) || d.krHan.get(c.stem)?.mixed) return same(w); // krdict has a native or mixed word so spelled (도로, 요리, 무리)
    if (c.ents.length > 1) return same(w); // a homograph the subtitle did not settle
    const lead = [...x.lead].length;
    return picked(w, [{at: lead, p: {n: c.stem.length, han: c.ents[0]![0], how: 'dict'}}]);
  };
  // A's output when it covers what the subtitle confirmed and more (應急 → 應急藥品)
  const widen = (r: Out, w: string, i: number): Out => {
    const a = aPath(w, i), wc = [...w];
    const nh = (cs: string[]) => cs.filter((c, k) => c !== wc[k]).length;
    if (!(a.cs.length === r.cs.length && r.cs.every((c, k) => c === wc[k] || c === a.cs[k]) && nh(a.cs) > nh(r.cs))) return r;
    return {cs: a.cs, how: a.cs.map((c, k) => c === wc[k] ? undefined : r.cs[k] === c ? r.how[k] : 'dict')};
  };
  return ws.map((w, i) => {
    if (beforeKin(ws, i)) return same(w);
    // 1 the stretches the Japanese subtitle confirms, not one it writes in katakana (a name or loanword, 이순신 → スンシン)
    const ps = convertEojeol(w, (b, p) => {
      const j = pickJa(d, b, p, ja);
      return !j || inKatakana(b.slice(p, p + j.n).join(''), ja.s) ? undefined : longer(d, b, p, j);
    });
    if (ps.length) return widen(picked(w, ps), w, i);
    // 2 the dictionary and the shape of the eojeol
    return aPath(w, i);
  });
}

/** One line of Korean (the eojeol are cut at white space): what the spike's convert returns, the eojeol joined by one space. */
export function convertLine(d: KoHanjaData, ko: string, ja: string, names = findNames(d, ko)): string {
  return convertWords(d, ko.split(/\s+/), prepJa(ja), names).map(o => o.cs.join('')).join(' ');
}

const lineText = (l: Cue['lines'][number]) => l.map(s => s.text ?? s.base).join('');
// a Japanese cue is the same scene when it overlaps by 0.3 s or by 30 % of the shorter cue (an edge just touching is not)
const overlaps = (a: Cue, b: Cue) => { const o = Math.min(a.end, b.end) - Math.max(a.start, b.start); return o > 0 && (o >= 0.3 || o >= 0.3 * Math.min(a.end - a.start, b.end - b.start)); };
const BRACKETS = /[(（［\[][^)）］\]]*[)）］\]]/g; // a CC subtitle's speaker and sound notes ([笑い声])

/** Every cue of a Korean subtitle, against the Japanese subtitle of the same title: nothing when there is none. A cue no Japanese cue overlaps
 *  is converted with an empty Japanese line (only words of one reading the dictionary is sure of). Works in slices of `ms` so a page keeps running. */
export async function convertCues(ko: Cue[], aux: {ja?: Cue[]}, d: KoHanjaData, ms = 15): Promise<HanjaCue[]> {
  const ja = aux.ja ?? [];
  if (!ja.length) return ko.map(c => ({lines: c.lines.map(() => [])}));
  const names = findNames(d, ko.flatMap(c => c.lines.map(lineText)).join('\n'));
  const out: HanjaCue[] = [];
  let t = performance.now();
  for (const c of ko) {
    if (performance.now() - t > ms) { await new Promise(r => setTimeout(r)); t = performance.now(); }
    const j = prepJa(ja.filter(x => overlaps(c, x)).map(x => x.lines.map(lineText).join(' ')).join(' ').replace(BRACKETS, ''));
    out.push({lines: c.lines.map(l => {
      const text = lineText(l), at: (HanjaChar | undefined)[] = [];
      const ws = [...text.matchAll(/\S+/g)];
      convertWords(d, ws.map(m => m[0]), j, names).forEach((o, i) => {
        let p = ws[i]!.index;
        [...ws[i]![0]].forEach((c0, k) => { const how = o.how[k]; if (how) at[p] = {ch: o.cs[k]!, how}; p += c0.length; });
      });
      return at;
    })});
  }
  return out;
}
