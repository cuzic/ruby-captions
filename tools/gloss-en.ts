// The English → Japanese meaning dictionary (the language pack gloss-en-ja, read by lib/gloss.ts). Run with node:
//   node tools/gloss-en.ts <olp-en-cefrj> <ejdict> <en_50k.txt>
//   <olp-en-cefrj>  a checkout of https://github.com/openlanguageprofiles/olp-en-cefrj (cefrj-vocabulary-profile-1.5.csv,
//                   octanove-vocabulary-profile-c1c2-1.0.csv)
//   <ejdict>        a checkout of https://github.com/kujirahand/EJDict (ejdict-hand, CC0: src/*.txt, `word[, variant] TAB sense / sense ...`)
//   <en_50k.txt>    FrequencyWords' English list (https://github.com/hermitdave/FrequencyWords, content/2018/en/en_50k.txt, `word count`)
// Then tools/gloss-learn.ts adds the words subtitles say, and tools/gloss-prior.ts puts first the sense they say most.
// It writes assets/gloss/en-ja.tsv.gz: `lemma TAB level TAB pos:gloss|cand|...;...` (lib/gloss.ts senseRow), cand: each translation of the sense (ejdict's , and ;) as
// lib/gloss.ts jaCands cuts it, for the Japanese subtitle to pick the sense with. The words: ejdict's lower-case one-word headwords among the
// TOP most frequent subtitle words (a form counts for its lemma: dumped for dump) or in the CEFR-J lists; capitalised headwords (names) are
// left out. The glosses: each sense's first translation (the one ejdict marks 『』 if any) without its notes, at most 3, the key and spoken
// senses and the part of speech CEFR-J gives the word first; assets/gloss/en-ja.glosses.tsv (written by hand) wins over them. went, children ... ("goの過去") take their
// lemma's senses. level: the word's CEFR-J level (1 A1 .. 6 C2; the lowest of its parts of speech); a word not in the lists takes the level
// its frequency rank would have in CEFR-J's sizes (A1 1,100, A2 2,400, B1 4,500, B2 7,000 words), past that 0 (rare).
import {registerHooks} from 'node:module';
import {readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {gzipSync, gunzipSync} from 'node:zlib';

// lib imports without the .ts the browser build does not need
registerHooks({resolve(spec, ctx, next) {
  try { return next(spec, ctx); } catch (e) { if (spec.startsWith('.')) return next(spec + '.ts', ctx); throw e; }
}});
const {enLemmas, senseRow} = await import('../lib/gloss.ts');

const TOP = 40000;
const here = (p: string) => new URL('../' + p, import.meta.url);
const [olp, ejdict, freq] = process.argv.slice(2);
if (!olp || !ejdict || !freq) throw new Error('usage: node tools/gloss-en.ts <olp-en-cefrj> <ejdict> <en_50k.txt>');

const LV: Record<string, number> = {A1: 1, A2: 2, B1: 3, B2: 4, C1: 5, C2: 6};
const POS: Record<string, string> = {noun: 'n', verb: 'v', adjective: 'a', adverb: 'b', interjection: 'i', preposition: 'p', conjunction: 'c'};
const level = new Map<string, number>(), firstPos = new Map<string, string>();
for (const f of ['cefrj-vocabulary-profile-1.5.csv', 'octanove-vocabulary-profile-c1c2-1.0.csv']) {
  const [head, ...rows] = readFileSync(`${olp}/${f}`, 'utf8').trim().split('\n');
  const cols = head!.split(','), col = cols.indexOf('CEFR'), pc = cols.indexOf('pos');
  for (const r of rows) {
    const cells = r.split(','), lv = LV[cells[col]!]; // the headword, pos and level columns have no quoted commas
    if (!lv) throw new Error(`${f}: no level in ${r}`);
    for (const w of cells[0]!.split('/').map(w => w.trim().toLowerCase())) {
      if (!w || (level.get(w) ?? 9) <= lv) continue;
      level.set(w, lv);
      firstPos.set(w, POS[cells[pc]!] ?? 'x');
    }
  }
}

// ejdict: headword → senses as written
const ej = new Map<string, string[]>();
for (const f of readdirSync(`${ejdict}/src`).filter(f => f.endsWith('.txt')).sort())
  for (const l of readFileSync(`${ejdict}/src/${f}`, 'utf8').split('\n')) {
    const [hw, body] = l.split('\t');
    if (!hw || !body) continue;
    for (const w of hw.split(',').map(w => w.trim())) if (/^[a-z][a-z'-]*$/.test(w) && !ej.has(w)) ej.set(w, body.split(' / '));
  }

const TAG: [RegExp, string][] = [[/《(名|C|U)》/, 'n'], [/《(動|他|自)》/, 'v'], [/《形》/, 'a'], [/《副》/, 'b'], [/《間》/, 'i'], [/《前》/, 'p'], [/《接》/, 'c']];
/** ejdict's translations (all, or the first) as short words without their notes. */
function translations(t: string, all: boolean): string[] {
  let g = t.replace(/[『』]/g, '').replace(/〈[^〈〉]*〉/g, '…').replace(/（/g, '(').replace(/）/g, ')');
  for (let o = ''; o !== g;) [o, g] = [g, g.replace(/\([^()]*\)|\[[^\]]*\]/g, '')];
  const parts = g.split(/[,;，；]/);
  return (all ? parts : parts.slice(0, 1)).map(p => p.replace(/^.*\)|\(.*$/, '').replace(/^(…|\.\.\.)+[をにのがとへでは]?/, '').replace(/…|=|\s/g, '')) // 〈人〉を告訴する: 告訴する
    .filter(g => g && g.length <= 14 && !/[a-zA-Z【】;\t:|]/.test(g));
}
/** One ejdict sense: its part of speech, gloss and all its translations, or null (nothing short left). */
function sense(s: string): {pos: string; g: string; words: string[]} | null {
  const pos = TAG.find(([re]) => re.test(s))?.[1] ?? 'x';
  const t = s.replace(/《[^》]*》|【[^】]*】/g, '');
  const g = translations(/『([^』]+)』/.exec(t)?.[1] ?? t, false)[0];
  return g ? {pos, g, words: translations(t, true)} : null;
}
const INFLECTED = /^([a-z]+)の.*(過去|複数|比較級|最上級|分詞|単数|現在)/;
function senses(w: string): string[] {
  let body = ej.get(w)!;
  const ref = INFLECTED.exec(body[0]!.replace(/《[^》]*》|【[^】]*】/g, ''))?.[1];
  if (ref && ej.has(ref) && ref !== w) body = ej.get(ref)!;
  // first the senses ejdict marks key (『』) or spoken (《話》, subtitles talk), then the part of speech CEFR-J lists the word in first
  // (well: the adverb, not the noun "a well"); a stable sort keeps ejdict's order within
  const p = firstPos.get(ref ?? w), key = (b: string, pos: string) => (/『|《話》|《俗》/.test(b) ? 0 : 2) + (pos === p ? 0 : 1);
  const out = body.flatMap(b => { const x = sense(b); return x ? [{...x, k: key(b, x.pos)}] : []; });
  const byGloss = new Map<string, {pos: string; words: string[]}>(); // one sense per `pos:gloss`, the translations of all of them
  for (const {pos, g, words} of out.sort((x, y) => x.k - y.k)) { const k = `${pos}:${g}`; byGloss.set(k, {pos, words: [...byGloss.get(k)?.words ?? [], ...words]}); }
  const rows = [...byGloss].slice(0, 3).map(([k, x]) => senseRow(x.pos, k.slice(2), x.words)), gs = rows.map(r => r.slice(2).split('|')[0]);
  // a cand that is another sense's gloss would pick both (心の傷跡's 傷跡, scar's sense 傷跡)
  return rows.map((r, i) => r.split('|').filter((c, j) => !j || gs.every((g, k) => k === i || g !== c)).join('|'));
}

// the rank of a lemma: the first of its forms in the subtitle frequency list
const rank = new Map<string, number>();
readFileSync(freq, 'utf8').split('\n').forEach((l, i) => {
  const l1 = enLemmas(l.split(' ')[0]!).find(c => ej.has(c));
  if (l1 && !rank.has(l1)) rank.set(l1, i + 1);
});
const byRank = (r: number | undefined) => r === undefined ? 0 : r <= 1100 ? 1 : r <= 2400 ? 2 : r <= 4500 ? 3 : r <= 7000 ? 4 : 0;

const hand = new Map(readFileSync(here('assets/gloss/en-ja.glosses.tsv'), 'utf8').trim().split('\n').map(l => {
  const [w, s, ...rest] = l.split('\t');
  if (!w || !s || rest.length || !s.split(';').every(s => /^[nvaibpcx]:\S/.test(s))) throw new Error(`bad row: ${l}`);
  return [w, s] as const;
}));
const words = [...new Set([...hand.keys(), ...[...ej.keys()].filter(w => (rank.get(w) ?? Infinity) <= TOP || level.has(w))])].sort();
const rows: string[] = [];
for (const w of words) {
  const s = hand.get(w)?.split(';').map(x => senseRow(x[0]!, x.slice(2), [x.slice(2)])).join(';') ?? senses(w).join(';');
  const ref = INFLECTED.exec((ej.get(w)?.[0] ?? '').replace(/《[^》]*》|【[^】]*】/g, ''))?.[1];
  if (s) rows.push(`${w}\t${level.get(w) ?? level.get(ref ?? '') ?? byRank(rank.get(w))}\t${s}`);
}
const text = rows.join('\n') + '\n', gz = gzipSync(text, {level: 9});
if (gunzipSync(gz).toString() !== text) throw new Error('read back differs');
writeFileSync(here('assets/gloss/en-ja.tsv.gz'), gz);
console.error(`${rows.length} words (${hand.size} by hand), ${gz.length} B`);
