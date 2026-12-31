// The Chinese → Japanese meaning dictionary (the language pack gloss-zh-ja, read by lib/gloss.ts). Run with node:
//   node tools/gloss-zh.ts <cedict.txt.gz> <jmdict-eng.json> <zh_cn_50k.txt> <ko-hanja-spike>
//   <cedict.txt.gz>    CC-CEDICT (https://www.mdbg.net/chinese/dictionary?page=cedict)
//   <jmdict-eng.json>  JMdict as JSON (jmdict-simplified, https://github.com/scriptin/jmdict-simplified, jmdict-eng-3.6.2.json)
//   <zh_cn_50k.txt>    FrequencyWords' Chinese list (https://github.com/hermitdave/FrequencyWords, content/2018/zh_cn/zh_cn_50k.txt)
//   <ko-hanja-spike>   ~/src/ko-hanja-spike, for its old → new (shinjitai) kanji table (methods/a/shin.ts)
// There is no open Chinese–Japanese dictionary, so the meaning goes by the two dictionaries' English:
// each CC-CEDICT sense (its English as a whole) votes for the JMdict words that have that English, the word's first senses and JMdict's
// first glosses and common words more (吃 to eat → 食べる); the same-looking word (the traditional form in shinjitai, a common JMdict
// word) gets a vote when its first sense shares an English word with CC-CEDICT's main senses (学生 → 学生), so a word with the same look
// and another meaning (手纸 toilet paper, 汽车 car) is mostly not taken. At most 2 senses, each with half the votes of the first or more;
// the kanji, the kana when JMdict writes the word usually in kana. Each sense as `pos:gloss|cand|...` (lib/gloss.ts senseRow), cand: the
// JMdict word's other spellings (its kanji, its kana when it is written in kana or katakana), for the Japanese subtitle to pick the sense with.
// The words: CC-CEDICT's words (not names) among the 30,000 most frequent subtitle words, each in simplified and traditional.
// level: by the frequency rank in CEFR-J's sizes (A1 1,100, A2 2,400, B1 4,500, B2 7,000 words), past that 0 (rare); no learner list
// (HSK's) is used. pos: v for a sense in "to ...", else x (CC-CEDICT has no parts of speech).
import {registerHooks} from 'node:module';
import {readFileSync, writeFileSync} from 'node:fs';
import {gzipSync, gunzipSync} from 'node:zlib';

// lib imports without the .ts the browser build does not need
registerHooks({resolve(spec, ctx, next) {
  try { return next(spec, ctx); } catch (e) { if (spec.startsWith('.')) return next(spec + '.ts', ctx); throw e; }
}});
const {senseRow} = await import('../lib/gloss.ts');

const TOP = 30000;
const here = (p: string) => new URL('../' + p, import.meta.url);
const [cedict, jmdict, freq, spike] = process.argv.slice(2);
if (!cedict || !jmdict || !freq || !spike) throw new Error('usage: node tools/gloss-zh.ts <cedict.txt.gz> <jmdict-eng.json> <zh_cn_50k.txt> <ko-hanja-spike>');
const {toShin} = await import(`${spike}/methods/a/shin.ts`) as {toShin: (s: string) => string};

const STOP = new Set('a an the to of in on at for and or be is are with by as one s sb sth something someone etc esp usu also see variant used abbr lit fig old cl not from that this it its into up out off over no very more than'.split(' '));
const stem = (w: string) => w.replace(/(ing|ed|es|s|ly|er|ness|ment|tion|ion)$/, '').replace(/(.)\1$/, '$1').replace(/e$/, '');
const words = (gl: string) => new Set(gl.toLowerCase().replace(/\([^)]*\)/g, ' ').split(/[^a-z]+/).filter(w => w.length > 1 && !STOP.has(w)).map(stem).filter(w => w.length > 1));
const norm = (g: string) => g.toLowerCase().replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();

// JMdict: a common kanji spelling → the English of its first sense; an English gloss → the Japanese words that have it, scored by where
// (the first gloss of the first sense counts most) and whether the word is common
// a sense JMdict marks humble, honorific, male, slang, old or rare is not the plain word a gloss wants (去 → 行く, not 参る)
const MARKED = new Set(['hum', 'hon', 'pol', 'male', 'fem', 'sl', 'vulg', 'derog', 'arch', 'obs', 'rare', 'obsc', 'dated', 'joc']);
type Jm = {kanji: {text: string; common: boolean}[]; kana: {text: string; common: boolean}[]; sense: {gloss: {text: string}[]; misc: string[]}[]};
const jmFirst = new Map<string, Set<string>>(), byGloss = new Map<string, Map<string, number>>(), spellings = new Map<string, string[]>();
for (const e of (JSON.parse(readFileSync(jmdict, 'utf8')) as {words: Jm[]}).words) {
  const common = [...e.kanji, ...e.kana].some(k => k.common);
  if (common) for (const k of e.kanji) if (k.common) jmFirst.set(k.text, words(e.sense[0]!.gloss.map(g => g.text).join(' ')));
  const kana = e.sense[0]?.misc.includes('uk') || !e.kanji.length;
  const ja = (kana ? e.kana : e.kanji).find(k => k.common)?.text ?? (kana ? e.kana : e.kanji)[0]?.text;
  if (!ja) continue;
  // the kanji of りんご (林檎); the kana of a word written in kanji only in katakana (物 モノ), its readings (がくせい) are not how a line writes it
  spellings.set(ja, [...spellings.get(ja) ?? [], ...e.kanji.map(k => k.text), ...e.kana.map(k => k.text).filter(k => kana || /^[ァ-ヿ]+$/.test(k))]);
  e.sense.forEach((s, si) => s.gloss.forEach((g, gi) => {
    const marked = s.misc.some(t => MARKED.has(t)) ? 0.3 : 1;
    const m = byGloss.get(norm(g.text)) ?? byGloss.set(norm(g.text), new Map()).get(norm(g.text))!;
    m.set(ja, Math.max(m.get(ja) ?? 0, (si ? 1 : 2) * (gi ? 1 : 2) * (common ? 2 : 0.25) * marked));
  }));
}

// CC-CEDICT: simplified → traditional, its senses (no names: their pinyin is capitalised)
// gl: each English of the word with its weight: an entry's first sense and a sense's first synonym ("to eat; to consume") count most,
// an entry in the neutral tone more (东西 dōngxi thing, not dōngxī east and west; 告诉 gàosu tell, not gàosù press charges)
const ce = new Map<string, {trad: string; gl: {g: string; w: number}[]}>();
for (const l of gunzipSync(readFileSync(cedict)).toString('utf8').split('\n')) {
  const m = /^(\S+) (\S+) \[([^\]]*)\] \/(.*)\/\s*$/.exec(l);
  if (!m || /^[A-Z]/.test(m[3]!)) continue;
  const gl = m[4]!.split('/').filter(g => !/^(variant of|old variant|surname |see |used in |abbr\. for|erhua variant|CL:|\(classifier)/.test(g));
  if (!gl.length) continue;
  const x = ce.get(m[2]!) ?? ce.set(m[2]!, {trad: m[1]!, gl: []}).get(m[2]!)!;
  const neutral = /\d5$/.test(m[3]!.trim()) ? 1.5 : 1;
  gl.forEach((sense, i) => sense.split('; ').forEach((g, j) => x.gl.push({g, w: neutral / (i + 1) / (j + 1)})));
}

const rank = new Map(readFileSync(freq, 'utf8').trim().split('\n').map((l, i) => [l.split(' ')[0]!, i + 1]));
const level = (r: number) => r <= 1100 ? 1 : r <= 2400 ? 2 : r <= 4500 ? 3 : r <= 7000 ? 4 : 0;
const rows = new Map<string, string>();
let same = 0, byEn = 0;
for (const [simp, {trad, gl}] of ce) {
  const r = rank.get(simp) ?? rank.get(trad);
  if (!r || r > TOP || !/^\p{Script=Han}+$/u.test(simp)) continue;
  // every CC-CEDICT sense votes for the Japanese words of its English, the first ones more; the same-looking word, when its first sense
  // shares a word with the first two of CC-CEDICT, gets a vote of its own
  const votes = new Map<string, number>(), pos = new Map<string, string>();
  for (const {g, w} of gl) for (const [ja, sc] of byGloss.get(norm(g)) ?? []) { votes.set(ja, (votes.get(ja) ?? 0) + sc * w); if (!pos.has(ja)) pos.set(ja, /^to /.test(g) ? 'v' : 'x'); }
  const look = [toShin(trad), trad].find(k => jmFirst.has(k)), first = words(gl.filter(x => x.w >= 0.5).map(x => x.g).join(' '));
  const isSame = !!look && [...jmFirst.get(look)!].some(w => first.has(w));
  if (isSame) { votes.set(look, (votes.get(look) ?? 0) + 3); if (!pos.has(look)) pos.set(look, /^to /.test(gl[0]!.g) ? 'v' : 'x'); }
  const top = [...votes].sort((a, b) => b[1] - a[1]), best = top[0]?.[1] ?? 0;
  const picked = top.filter(([, v]) => v >= Math.max(2, best / 2)).slice(0, 2).map(([ja]) => ja);
  const senses = picked.map(ja => senseRow(pos.get(ja)!, ja, [ja, ...spellings.get(ja) ?? []]));
  if (senses.length) picked[0] === look ? same++ : byEn++;
  if (!senses.length) continue;
  for (const w of new Set([simp, trad])) if (!rows.has(w)) rows.set(w, `${w}\t${level(r)}\t${senses.join(';')}`);
}
const text = [...rows.keys()].sort().map(w => rows.get(w)).join('\n') + '\n', gz = gzipSync(text, {level: 9});
if (gunzipSync(gz).toString() !== text) throw new Error('read back differs');
writeFileSync(here('assets/gloss/zh-ja.tsv.gz'), gz);
console.error(`${same + byEn} words (${same} same, ${byEn} by English), ${rows.size} rows with the traditional forms, ${gz.length} B`);
