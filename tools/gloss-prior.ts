// The first sense of a meaning pack's words, by subtitles: run after tools/gloss-en.ts or tools/gloss-ko.ts and tools/gloss-learn.ts, with node:
//   node tools/gloss-prior.ts en <OpenSubtitles.en-ja> [--skip <titles>]   the OPUS files without .en / .ja / .ids, as tools/gloss-learn.ts
//   node tools/gloss-prior.ts ko <OpenSubtitles.ja-ko> [--skip <titles>]
// It rewrites assets/gloss/<lang>-ja.tsv.gz: for a word with more than one sense, the sense the Japanese line of a pair picks (lib/gloss.ts
// pickSense, the line alone) at least MIN times, in SHARE of the word's lines and in more than half of its picks goes first (tire 疲れさせる → タイヤ, 수상하다 受賞する → 怪しい): the
// first sense is what a line no Japanese subtitle picks for shows. The words written by hand (assets/gloss/en-ja.glosses.tsv) keep their order.
import {registerHooks} from 'node:module';
import {readFileSync, writeFileSync} from 'node:fs';
import {gzipSync, gunzipSync} from 'node:zlib';

registerHooks({resolve(spec, ctx, next) {
  try { return next(spec, ctx); } catch (e) { if (spec.startsWith('.')) return next(spec + '.ts', ctx); throw e; }
}});
const {enLemmas, headOf, parseGloss, pickSense} = await import('../lib/gloss.ts');
const {readPairs} = await import('./opus.ts');

// most words have few lines: 5 kept too many on the dictionary's first sense; but 2 of a word's 245 lines are no majority (damned のろわれた)
const MIN = 2, SHARE = 0.03; // dev ko 53.75 → 55.10, en 50.76 → 51.54
const here = (p: string) => new URL('../' + p, import.meta.url);
const [lang, src] = process.argv.slice(2);
if ((lang !== 'en' && lang !== 'ko') || !src) throw new Error('usage: node tools/gloss-prior.ts en <OpenSubtitles.en-ja> | ko <OpenSubtitles.ja-ko> [--skip <titles>]');

const pairs = readPairs(lang, src, process.argv.includes('--skip') ? process.argv[process.argv.indexOf('--skip') + 1] : undefined);
const file = here(`assets/gloss/${lang}-ja.tsv.gz`), text = gunzipSync(readFileSync(file)).toString(), d = parseGloss(text);
const hand = lang === 'en' ? new Set(readFileSync(here('assets/gloss/en-ja.glosses.tsv'), 'utf8').split('\n').map(l => l.split('\t')[0])) : new Set();

// a noun's or interjection's gloss, in English an adjective's or adverb's too (字句を追って → 文字通り; Korean ones would go to a kanji stem, 可愛): the word of the sense the lines say most, when MIN times and twice as often as the gloss (놈 奴等 → 奴); its
// cands are whole words (a verb's are stems: 掘り), but for the ones cut like a verb (今すぐ → 今す): a word of the line's (Intl.Segmenter's),
// and not a piece of the gloss (情報提供者 is no 情報)
// a kanji word inside a longer kanji run is no word of the line's (情報 of 情報提供者, 衛生 of 衛生兵)
const HAN = /^\p{Script=Han}+$/u;
const seg = new Intl.Segmenter('ja', {granularity: 'word'}), WORDY = new Set(['n', 'i']), NAMED = new Set([...WORDY, ...lang === 'en' ? ['a', 'b'] : []]), said = new Map<string, Map<string, number>>();
const lines = new Map<string, number>(), picks = new Map<string, number[]>(), ownBase = new Map<string, [number, number, string]>();
for (const [s, ja] of pairs) { let jaWords: Set<string> | undefined; for (const w of s.match(/[\p{L}\p{M}'’]+/gu) ?? []) {
  const l = headOf(w, d, lang), b = lang === 'en' && l ? enLemmas(w).find(x => x !== l && d.has(x)) : undefined;
  if (b && (d.get(b)!.level || 9) < (d.get(l!)!.level || 9)) { // trying: its own senses (つらい) or try's?
    const n = ownBase.get(l!) ?? ownBase.set(l!, [0, 0, b]).get(l!)!;
    if (pickSense(d.get(l!)!, ja, ja) >= 0) n[0]++;
    if (pickSense(d.get(b)!, ja, ja) >= 0) n[1]++;
  }
  if (l && !hand.has(l)) for (const [i, x] of d.get(l)!.senses.entries()) if (NAMED.has(x.pos)) { // which of a sense's words the lines say
    const n = said.get(`${l}\t${i}`) ?? said.set(`${l}\t${i}`, new Map()).get(`${l}\t${i}`)!;
    jaWords ??= new Set([...seg.segment(ja)].filter(x => !(HAN.test(x.segment) && (HAN.test(ja[x.index - 1] ?? '') || HAN.test(ja[x.index + x.segment.length] ?? '')))).map(x => x.segment).concat(ja.match(/\p{Script=Han}+/gu) ?? [])); // a whole kanji run is a word too (依頼人 the segmenter cuts 依頼|人)
    for (const c of [x.gloss, ...x.cands]) if (c === x.gloss ? ja.includes(c) : jaWords.has(c)) n.set(c, (n.get(c) ?? 0) + 1);
  }
  if (!l || d.get(l)!.senses.length < 2) continue;
  lines.set(l, (lines.get(l) ?? 0) + 1);
  const i = pickSense(d.get(l)!, ja, ja);
  if (i < 0) continue;
  const n = picks.get(l) ?? picks.set(l, []).get(l)!;
  n[i] = (n[i] ?? 0) + 1;
} }
// Korean: krdict often gives a word's hanja for its Japanese (관건 関鍵, 묵념 黙念, 정성 精誠): a noun's gloss in kanji Japanese lines say less than
// RARE times goes to the word of its sense (two chars or more) they say most, when COMMON times (精誠 → 真心, 集積物 → 堆積物, 正子 → 午前零時)
const RARE = 3, COMMON = 10, inJa = new Map<string, number>();
if (lang === 'ko') {
  for (const e of d.values()) for (const x of e.senses) if (WORDY.has(x.pos) && /^\p{Script=Han}+$/u.test(x.gloss)) for (const c of [x.gloss, ...x.cands]) if (c.length > 1) inJa.set(c, 0);
  for (const [, ja] of pairs) for (let i = 0; i < ja.length; i++) for (let k = 2; k <= 6; k++) { const v = inJa.get(ja.slice(i, i + k)); if (v !== undefined) inJa.set(ja.slice(i, i + k), v + 1); }
}
let moved = 0, renamed = 0;
const rows = text.split('\n').map(row => {
  const [w, lv] = row.split('\t'), senses = row.split('\t')[2]?.split(';').map((x, i) => {
    const n = said.get(`${w}\t${i}`), [g, ...cs] = x.slice(2).split('|');
    const [c, k] = [...n ?? []].filter(([c]) => !g!.includes(c)).sort((a, b) => b[1] - a[1])[0] ?? ['', 0];
    const ja = (y: string) => inJa.get(y) ?? 0, most = cs.filter(y => y.length > 1).sort((a, b) => ja(b) - ja(a))[0] ?? '';
    const to = k >= MIN && k > 2 * (n!.get(g!) ?? 0) ? c : WORDY.has(x[0]!) && inJa.has(g!) && ja(g!) < RARE && ja(most) >= COMMON ? most : '';
    if (!to) return x;
    renamed++;
    return `${x.slice(0, 2)}${to}|${[g, ...cs.filter(y => y !== to)].join('|')}`;
  }).join(';'), n = w && picks.get(w);
  if (w && senses) row = `${w}\t${lv}\t${senses}`;
  if (!n || hand.has(w)) return row;
  const all = n.reduce((a, b) => a + (b ?? 0), 0), top = n.reduce((t, x, i) => (x ?? 0) > (n[t] ?? 0) ? i : t, 0);
  if (!top || n[top]! < MIN || n[top]! < SHARE * lines.get(w)! || n[top]! * 2 <= all) return row;
  const ss = senses!.split(';');
  moved++;
  return `${w}\t${lv}\t${[ss[top], ...ss.filter((_, i) => i !== top)].join(';')}`;
});
// a form read as its easier lemma: the lemma's senses go first when the lines pick them at least MIN times and twice as often as its own (trying
// しようとする not つらい, means 意味する not 方法); its level stays. shortcut: the lemma's level is not taken (a B2 reader knows trying), as the score wants a gloss shown
const at = new Map(rows.map((r, i) => [r.split('\t')[0]!, i]));
let based = 0;
for (const [w, [own, base, b]] of ownBase) {
  if (base < MIN || base <= 2 * own || hand.has(w) || !at.has(b)) continue;
  const [, lv, ss] = rows[at.get(w)!]!.split('\t'), bs = rows[at.get(b)!]!.split('\t')[2]!.split(';');
  const all = [...bs, ...ss!.split(';')], key = (x: string) => x.split('|')[0];
  rows[at.get(w)!] = `${w}\t${lv}\t${all.filter((x, i) => all.findIndex(y => key(y) === key(x)) === i).join(';')}`; // one per pos:gloss, the first
  based++;
}
const out = rows.join('\n'), gz = gzipSync(out, {level: 9});
if (gunzipSync(gz).toString() !== out) throw new Error('read back differs');
writeFileSync(file, gz);
console.error(`${lang}: ${pairs.length} line pairs, ${picks.size} words picked, ${moved} with another first sense, ${renamed} glosses renamed, ${based} read as their lemma, ${gz.length} B`);
