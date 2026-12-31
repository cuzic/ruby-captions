// Meanings under hard words (settings.gloss): a short Japanese gloss from the language pack gloss-<lang>-ja (gloss-en-ja: tools/gloss-en.ts),
// for a word whose CEFR level is the one chosen for its language (settings.glossLevel) or above. The first sense is the default one; picking the sense from the
// Japanese subtitle comes later (research_notes/meaning-ruby-design.md 5).
import {NSUF, PARTS} from './ko-hanja/a';

export interface GlossEntry {level: number; senses: {pos: string; gloss: string}[]} // level 1 A1 .. 6 C2, 0 not in the lists (a rare word)
export type GlossDict = Map<string, GlossEntry>;

/** The pack's text (`lemma TAB level TAB pos:gloss;...`), only the words `want` keeps. */
export function parseGloss(text: string, want: (lemma: string) => boolean = () => true): GlossDict {
  const d: GlossDict = new Map();
  for (const l of text.split('\n')) {
    const [w, lv, senses] = l.split('\t');
    if (!w || !senses || !want(w)) continue;
    d.set(w, {level: Number(lv), senses: senses.split(';').map(s => ({pos: s.slice(0, 1), gloss: s.slice(2)}))});
  }
  return d;
}

const CONS = /([bcdfghjklmnpqrstvwxz])\1$/;
/** The dictionary forms an English word may be, most likely first (the word itself, then the -s, -ed, -ing, -er, -est ones and -'s). */
export function enLemmas(word: string): string[] {
  const w = word.toLowerCase().replace(/['’]s$/, ''), out = [w];
  const stem = (suf: string, ...adds: string[]) => {
    if (!w.endsWith(suf) || w.length - suf.length < 2) return;
    const b = w.slice(0, -suf.length);
    for (const a of adds) out.push(b + a);
    if (CONS.test(b)) out.push(b.slice(0, -1)); // stopped -> stop
  };
  stem('ies', 'y'); stem('es', ''); if (!/ss$/.test(w)) stem('s', '');
  stem('ied', 'y'); stem('ed', '', 'e');
  stem('ing', '', 'e');
  stem('ier', 'y'); stem('iest', 'y'); stem('er', '', 'e'); stem('est', '', 'e');
  return [...new Set(out)];
}

const S0 = 0xac00, syl = (c: number, v: number, j: number) => String.fromCharCode(S0 + c * 588 + v * 28 + j);
const jamo = (s: string): [number, number, number] => { const c = s.charCodeAt(0) - S0; return [Math.floor(c / 588), Math.floor(c / 28) % 21, c % 28]; };
const UNCONTRACT: Record<number, number> = {9: 8, 14: 13, 6: 20, 4: 18, 10: 11}; // 와→오 워→우 여→이 어→으 왜→외
/** The verb stems a start of a Korean eojeol may be: itself, without its ㄴ ㄹ ㅁ ㅂ ㅆ (간 갈 갔 → 가), and with 아/어 undone (해→하 봐→보 써→쓰),
 * 르 (몰라→모르), ㅂ (도와→돕), ㄷ (들→듣) and ㄹ-dropping (아→알) verbs read back. shortcut: no ㅅ (나아→낫) or ㅎ (하얀→하얗) verbs; add them if missed. */
function koStems(p: string): string[] {
  const pre = p.slice(0, -1), [c, v, j] = jamo(p.slice(-1)), out = [p];
  const bare = [4, 8, 16, 17, 20].includes(j) ? pre + syl(c, v, 0) : null;
  for (const f of bare ? [p, bare] : [p]) {
    const [fc, fv] = jamo(f.slice(-1)), fpre = f.slice(0, -1), [pc, pv, pj] = fpre ? jamo(fpre.slice(-1)) : [-1, -1, -1], ppre = fpre.slice(0, -1);
    if (f !== p) out.push(f);
    if (fc === 18 && fv === 1) out.push(fpre + '하'); // 해 → 하
    if (UNCONTRACT[fv] !== undefined) out.push(fpre + syl(fc, UNCONTRACT[fv]!, 0));
    if (fc === 5 && (fv === 0 || fv === 4) && pj === 8) out.push(ppre + syl(pc, pv, 0) + '르'); // 몰라 → 모르
    if (fc === 11 && (fv === 9 || fv === 14 || fv === 13) && pc >= 0 && pj === 0) out.push(ppre + syl(pc, pv, 17)); // 도와 추워 추우 → 돕 춥
  }
  if (j === 8) out.push(pre + syl(c, v, 7)); // 들 → 듣
  if (!j) out.push(pre + syl(c, v, 8)); // 아(는) → 알
  return out;
}
// how what follows a verb stem starts: endings (먹고 먹는 먹어), 시 for respect, and the verbs that help (먹어 봐, 가 버렸다)
const VERB_NEXT = '었았였다고지는니냐네나게기자거던도든면며라러려소구군길래대겠잖더습시셨셔세십어아여요서야음은을으께까주줘줬준줄줍봐보봤본볼버있놓놔놨두둬뒀져졌';
/** The dictionary forms a Korean eojeol may be, longest start first, a verb before a noun: the noun before its particles (사람들이 → 사람), the verb or adjective
 * whose form it is (했어요 → 하다). Many are not words: the dictionary keeps those that are. */
export function koLemmas(word: string): string[] {
  const out: string[] = [];
  for (let i = word.length; i >= 1; i--) {
    const p = word.slice(0, i), rest = word.slice(i);
    // the verb first: 가는 is 가다 more likely than 가 "edge" + 는
    if (!rest || VERB_NEXT.includes(rest[0]!)) for (const st of koStems(p)) out.push(st + '다'); // 주역이 is not 주다 + 역이
    if (PARTS.has(rest) || NSUF.some(n => rest.startsWith(n) && PARTS.has(rest.slice(n.length)))) out.push(p);
  }
  return [...new Set(out)];
}

// The dictionary forms a word of a language may be; a language without its own: the word in lower case
const LEMMAS: Record<string, (word: string) => string[]> = {en: enLemmas, ko: koLemmas};
export const lemmasOf = (lang: string) => LEMMAS[lang] ?? ((w: string) => [w.toLowerCase()]);

/** The gloss to show under the word, or null (not in the dictionary, or not harder than `upTo`, the highest level the viewer knows). */
export function glossOf(word: string, d: GlossDict, upTo: number, lemmas: (word: string) => string[]): string | null {
  for (const l of lemmas(word)) {
    const e = d.get(l);
    if (!e) continue;
    if (e.level && e.level <= upTo) return null;
    return e.senses[0]!.gloss.replace(/\(.*?\)/g, ''); // the note in brackets (振る(恋人を)) is for the full entry, not the ruby
  }
  return null;
}
