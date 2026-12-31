// Meanings under hard words (settings.gloss): a short Japanese gloss from the language pack gloss-<lang>-ja (gloss-en-ja: tools/gloss-en.ts),
// for a word whose CEFR level is the one chosen for its language (settings.glossLevel) or above. The first sense is the default one; picking the sense from the
// Japanese subtitle comes later (research_notes/meaning-ruby-design.md 5).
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

// The dictionary forms a word of a language may be; a language without its own: the word in lower case
const LEMMAS: Record<string, (word: string) => string[]> = {en: enLemmas};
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
