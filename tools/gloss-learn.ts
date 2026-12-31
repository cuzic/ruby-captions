// The Japanese words subtitles say for a meaning pack's words, learnt from parallel subtitles: run after tools/gloss-en.ts or tools/gloss-ko.ts
// and before tools/gloss-prior.ts, with node:
//   node tools/gloss-learn.ts en <OpenSubtitles.en-ja> [--hold] [--skip <titles>]   the OPUS files without .en / .ja / .ids (or tools/opus.ts' .json)
//   node tools/gloss-learn.ts ko <OpenSubtitles.ja-ko> [--hold] [--skip <titles>]
//   --hold: leave out every 10th pair (the ones a test of the pack is run on); --skip: leave out these titles (tools/opus.ts)
// The dictionaries miss how subtitles say a word (scum クズ, chip チップ, offshore 海外): a Japanese word (Intl.Segmenter's, as in the browser) is
// learnt for a headword (lib/gloss.ts headOf) when their lines go together: in at least MIN pairs of at least TITLES titles (a name of one film
// is not a translation; the en-ja pairs have no titles, each 1,000 lines counts as one), in PJ of the headword's lines, in PE of the word's,
// LIFT times more often than in all lines, and with a log-likelihood ratio of LLR. At most KEEP per headword, of two characters or more (katakana three: ジェイソン・ボーン is
// cut into ジェイ ソン ボー ン; hiragana alone is too often a piece of grammar: として), and
// not one the senses already have. One that shares a kanji with the words of one sense, or is one of them in katakana (クズ くず), goes to that sense; one that shares with none
// (チップ) is a sense of its own at the end (its gloss the word itself), when PE_OWN of its lines have the headword (not ギャラクティカ, a series
// the word raider is in); one that shares with more is left out.
import {registerHooks} from 'node:module';
import {readFileSync, writeFileSync} from 'node:fs';
import {gzipSync, gunzipSync} from 'node:zlib';

registerHooks({resolve(spec, ctx, next) {
  try { return next(spec, ctx); } catch (e) { if (spec.startsWith('.')) return next(spec + '.ts', ctx); throw e; }
}});
const {headOf, parseGloss} = await import('../lib/gloss.ts');
const {readPairs} = await import('./opus.ts');

const OTHER = 0.5; // dev en 52.06 → 52.29 (blunt 外傷 gone); 0.3 the same
const MIN = 4, TITLES = 3, PJ = 0.08, PE = 0.02, PE_OWN = 0.2, LIFT = 5, LLR = 20, KEEP = 4;
const here = (p: string) => new URL('../' + p, import.meta.url);
const [lang, src] = process.argv.slice(2), hold = process.argv.includes('--hold'), skip = process.argv[process.argv.indexOf('--skip') + 1];
if ((lang !== 'en' && lang !== 'ko') || !src) throw new Error('usage: node tools/gloss-learn.ts en <OpenSubtitles.en-ja> | ko <OpenSubtitles.ja-ko> [--hold] [--skip <titles>]');

const pairs = readPairs(lang, src, process.argv.includes('--skip') ? skip : undefined); // [source line, Japanese line, title]
const file = here(`assets/gloss/${lang}-ja.tsv.gz`), text = gunzipSync(readFileSync(file)).toString(), d = parseGloss(text);

const seg = new Intl.Segmenter('ja', {granularity: 'word'});
const jaWords = (t: string) => [...new Set([...seg.segment(t)].flatMap(s => s.isWordLike && [...s.segment].length > (/^[ァ-ヿ]+$/.test(s.segment) ? 2 : 1) && /[\p{Script=Han}ァ-ヿ]/u.test(s.segment) && !/^[\p{N}a-zA-Zａ-ｚＡ-Ｚー]+$/u.test(s.segment) ? [s.segment] : []))];
const heads = (t: string) => [...new Set((t.match(/[\p{L}\p{M}'’]+/gu) ?? []).flatMap(w => headOf(w, d, lang) ?? []))];

// a word another headword of the line says (blunt force trauma 鈍的外傷: trauma's 外傷, not blunt's), by the dictionaries' senses
const said = new Map<string, string[]>(), says = (h: string, j: string) => (said.get(h) ?? said.set(h, d.get(h)!.senses.flatMap(x => [x.gloss.replace(/\(.*?\)/g, ''), ...x.cands]).filter(c => c.length > 1)).get(h)!).some(c => j.includes(c));
// a katakana word that sounds like another word of the line is that word's (Umbrella Corporation アンブレラ: umbrella's, not corporation's;
// license ライセンス), by their consonants: k g, s z j ch sh th, t d, n m, h f, b p v, r l
const KS: [RegExp, string][] = [[/[カ-ゴ]/, 'K'], [/[サ-ゾチヂツヅ]/, 'S'], [/[タダテデトド]/, 'T'], [/[ナ-ノマ-モン]/, 'N'], [/[バビブベボパピプペポヴ]/, 'B'], [/[ハ-ホフ]/, 'H'], [/[ラ-ロ]/, 'R']];
const skel = (s: string) => s.replace(/(.)\1+/g, '$1');
const kSkel = (j: string) => skel([...j].map(c => KS.find(([re]) => re.test(c))?.[1] ?? '').join(''));
const eSkel = (w: string) => skel(w.toLowerCase().replace(/[^a-z]/g, '').replace(/([aeiou])r$|e$/, '$1')
  .replace(/ph/g, 'H').replace(/th|sh|ch|c(?=[eiy])|g(?=[eiy])|[sjz]/g, 'S').replace(/ck|qu|[cgkq]/g, 'K').replace(/x/g, 'KS').replace(/[td]/g, 'T')
  .replace(/^h/, 'H').replace(/f/g, 'H').replace(/[bpv]/g, 'B').replace(/[rl]/g, 'R').replace(/[mn]/g, 'N').replace(/[a-z]/g, ''));
// Korean: a hangul word, or its start before the particles, that sounds like a katakana word (아다마가 アダマ, 고든 ゴードン); ㅇ ㅅ as finals are ン ト
const HI = 'KKNTTRNBBSSxSSSKTBH', HF = 'xKKKNNNTRKNBRTBHNBBTTNSSKTBH';
const hSkel = (w: string) => skel([...w].map(c => { const x = c.charCodeAt(0) - 0xac00; return x < 0 || x > 11171 ? '' : HI[Math.floor(x / 588)]! + HF[x % 28]!; }).join('').replace(/x/g, ''));
const sounds = (w: string, j: string) => /^[ァ-ヿ]+$/.test(j) && kSkel(j).length > 1 &&
  (lang === 'ko' ? [...w].some((_, i) => hSkel(w.slice(0, i + 1)) === kSkel(j)) : kSkel(j) === eSkel(w));
const ne = new Map<string, number>(), nj = new Map<string, number>(), pair = new Map<string, {k: number; titles: number; last: string; other: number; named: number}>();
let N = 0;
pairs.forEach(([s, ja, title], i) => {
  if (hold && i % 10 === 0 || !s || !ja) return;
  N++;
  const js = jaWords(ja);
  for (const j of js) nj.set(j, (nj.get(j) ?? 0) + 1);
  const hs = heads(s), ws = s.match(/[\p{L}\p{M}'’]+/gu) ?? [];
  for (const e of hs) {
    ne.set(e, (ne.get(e) ?? 0) + 1);
    for (const j of js) {
      const p = pair.get(e + '\t' + j) ?? pair.set(e + '\t' + j, {k: 0, titles: 0, last: '', other: 0, named: 0}).get(e + '\t' + j)!;
      p.k++;
      if (hs.some(h => h !== e && says(h, j)) || ws.some(w => headOf(w, d, lang) !== e && sounds(w, j))) p.other++;
      if (lang === 'ko' && ws.some(w => sounds(w, j))) p.named++;
      if (p.last !== title) { p.titles++; p.last = title; }
    }
  }
});

const xl = (k: number, n: number, p: number) => k * Math.log(Math.max(p, 1e-12)) + (n - k) * Math.log(Math.max(1 - p, 1e-12));
const llr = (k1: number, n1: number, k2: number, n2: number) =>
  2 * (xl(k1, n1, k1 / n1) + xl(k2, n2, k2 / n2) - xl(k1, n1, (k1 + k2) / (n1 + n2)) - xl(k2, n2, (k1 + k2) / (n1 + n2)));
const learnt = new Map<string, [string, number, number, number][]>(); // word, LLR, the share of its lines, of the pairs a hangul word sounds like it
for (const [key, {k, titles, other, named}] of pair) {
  if (k < MIN || titles < TITLES || other > OTHER * k) continue;
  const [e, j] = key.split('\t') as [string, string], n1 = ne.get(e)!, n2 = nj.get(j)!;
  if (k / n1 < PJ || k / n2 < PE || k / n1 < LIFT * n2 / N) continue;
  const s = llr(k, n1, n2 - k, N - n1);
  if (s >= LLR) (learnt.get(e) ?? learnt.set(e, []).get(e)!).push([j, s, k / n2, named / k]);
}

const hira = (s: string) => s.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60)); // クズ くず
const han = (s: string) => new Set([...s].filter(c => /\p{Script=Han}/u.test(c)));
let added = 0, own = 0;
const rows = text.split('\n').map(row => {
  const [w, lv, senses] = row.split('\t'), got = w && learnt.get(w);
  if (!got) return row;
  const ss = senses!.split(';').map(s => s.split('|')); // [pos:gloss, cand, ...]
  const words = (x: string[]) => [x[0]!.slice(2).replace(/\(.*?\)/g, ''), ...x.slice(1)];
  for (const [j, , pe, named] of got.sort((a, b) => b[1] - a[1]).slice(0, KEEP)) {
    if (ss.some(x => words(x).some(c => j.includes(c)))) continue; // the senses find its lines already (意味 is still learnt beside を意味)
    // a kanji word inside a kanji word of the senses is a piece the segmenter cut from it (売春 of 売春婦, 情報 of 情報員), not a word of its own;
    // Korean only: in English the dictionaries' long glosses hold the word the lines say (paperwork 書類仕事 → 書類; dev en 52.33 → 52.00)
    if (lang === 'ko' && /^\p{Script=Han}+$/u.test(j) && ss.some(x => words(x).some(c => /^\p{Script=Han}+$/u.test(c) && c.includes(j)))) continue;
    const hj = han(j), inside = ss.filter(x => words(x).some(c => c.includes(j))); // 意味 goes to 意味を持つ, not also to 意図 for the 意
    const to = inside.length ? inside : ss.filter(x => words(x).some(c => [...han(c)].some(ch => hj.has(ch)) || hira(c) === hira(j)));
    if (to.length > 1) continue;
    if (to.length) to[0]!.push(j);
    // a name (고든 ゴードン read as 고다) is no sense of its own; a loanword that joins one is kept (기린 キリン)
    else if (pe >= PE_OWN && named <= OTHER) { ss.push([`x:${j}`]); own++; }
    else continue;
    added++;
  }
  return `${w}\t${lv}\t${ss.map(x => x.join('|')).join(';')}`;
});
const out = rows.join('\n'), gz = gzipSync(out, {level: 9});
if (gunzipSync(gz).toString() !== out) throw new Error('read back differs');
writeFileSync(file, gz);
console.error(`${lang}: ${N} pairs${hold ? ' (every 10th held out)' : ''}, ${learnt.size} headwords with words learnt, ${added} words added (${own} as senses of their own), ${gz.length} B`);
