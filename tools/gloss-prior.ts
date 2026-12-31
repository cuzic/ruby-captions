// The first sense of a meaning pack's words, by subtitles: run after tools/gloss-en.ts or tools/gloss-ko.ts and tools/gloss-learn.ts, with node:
//   node tools/gloss-prior.ts en <en-ja.json>      OPUS OpenSubtitles en-ja line pairs as JSON lines {"text": English, "output": Japanese}
//                                                   (~/src/meaning-ruby-spike/data/opus-hf/en-ja.head.json)
//   node tools/gloss-prior.ts ko <OpenSubtitles.ja-ko>   the OPUS ja-ko files without their .ko / .ja ending (~/src/ko-hanja-spike/data/opus/)
// It rewrites assets/gloss/<lang>-ja.tsv.gz: for a word with more than one sense, the sense the Japanese line of a pair picks (lib/gloss.ts
// pickSense, the line alone) at least MIN times and in more than half of its picks goes first (tire 疲れさせる → タイヤ, 수상하다 受賞する → 怪しい): the
// first sense is what a line no Japanese subtitle picks for shows. The words written by hand (assets/gloss/en-ja.glosses.tsv) keep their order.
import {registerHooks} from 'node:module';
import {readFileSync, writeFileSync} from 'node:fs';
import {gzipSync, gunzipSync} from 'node:zlib';

registerHooks({resolve(spec, ctx, next) {
  try { return next(spec, ctx); } catch (e) { if (spec.startsWith('.')) return next(spec + '.ts', ctx); throw e; }
}});
const {enLemmas, headOf, parseGloss, pickSense} = await import('../lib/gloss.ts');

const MIN = 5;
const here = (p: string) => new URL('../' + p, import.meta.url);
const [lang, src] = process.argv.slice(2);
if ((lang !== 'en' && lang !== 'ko') || !src) throw new Error('usage: node tools/gloss-prior.ts en <en-ja.json> | ko <OpenSubtitles.ja-ko>');

const pairs: [string, string][] = lang === 'en'
  ? readFileSync(src, 'utf8').split('\n').flatMap(l => { try { const j = JSON.parse(l); return [[j.text, j.output]]; } catch { return []; } })
  : (ja => readFileSync(src + '.ko', 'utf8').split('\n').map((k, i): [string, string] => [k, ja[i] ?? '']))(readFileSync(src + '.ja', 'utf8').split('\n'));
const file = here(`assets/gloss/${lang}-ja.tsv.gz`), text = gunzipSync(readFileSync(file)).toString(), d = parseGloss(text);
const hand = lang === 'en' ? new Set(readFileSync(here('assets/gloss/en-ja.glosses.tsv'), 'utf8').split('\n').map(l => l.split('\t')[0])) : new Set();

const picks = new Map<string, number[]>(), ownBase = new Map<string, [number, number, string]>();
for (const [s, ja] of pairs) for (const w of s.match(/[\p{L}\p{M}'’]+/gu) ?? []) {
  const l = headOf(w, d, lang), b = lang === 'en' && l ? enLemmas(w).find(x => x !== l && d.has(x)) : undefined;
  if (b && (d.get(b)!.level || 9) < (d.get(l!)!.level || 9)) { // trying: its own senses (つらい) or try's?
    const n = ownBase.get(l!) ?? ownBase.set(l!, [0, 0, b]).get(l!)!;
    if (pickSense(d.get(l!)!, ja, ja) >= 0) n[0]++;
    if (pickSense(d.get(b)!, ja, ja) >= 0) n[1]++;
  }
  if (!l || d.get(l)!.senses.length < 2) continue;
  const i = pickSense(d.get(l)!, ja, ja);
  if (i < 0) continue;
  const n = picks.get(l) ?? picks.set(l, []).get(l)!;
  n[i] = (n[i] ?? 0) + 1;
}
let moved = 0;
const rows = text.split('\n').map(row => {
  const [w, lv, senses] = row.split('\t'), n = w && picks.get(w);
  if (!n || hand.has(w)) return row;
  const all = n.reduce((a, b) => a + (b ?? 0), 0), top = n.reduce((t, x, i) => (x ?? 0) > (n[t] ?? 0) ? i : t, 0);
  if (!top || n[top]! < MIN || n[top]! * 2 <= all) return row;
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
console.error(`${lang}: ${pairs.length} line pairs, ${picks.size} words picked, ${moved} with another first sense, ${based} read as their lemma, ${gz.length} B`);
