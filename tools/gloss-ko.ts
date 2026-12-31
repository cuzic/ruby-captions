// The Korean → Japanese meaning dictionary (the language pack gloss-ko-ja, read by lib/gloss.ts). Run with node:
//   node tools/gloss-ko.ts <data> <unihan>
//   <data>  ~/src/ko-hanja-spike/data as its fetch.sh gets it: krdict/xml/*.xml (한국어기초사전, 2019-08-02 dump of
//           https://github.com/spellcheck-ko/korean-dict-nikl-krdict) and freq/ko_full.txt (FrequencyWords)
//   <unihan>  Unihan_OtherMappings.txt (Unicode 18.0.0), for kJoyoKanji
// Then tools/gloss-learn.ts adds the words subtitles say, and tools/gloss-prior.ts puts first the sense they say most.
// Writes assets/gloss/ko-ja.tsv.gz: `lemma TAB level TAB pos:gloss|cand|...;...` (lib/gloss.ts senseRow), one row per headword (its homonyms'
// senses together, the easier entry first), each sense's Japanese equivalent cut to its first word: of 「よみ【表記】」 the written form, or the
// reading when the form has a kanji outside the jōyō list (林檎 → りんご). cand: every word of the equivalent (each written form, the reading
// of one without), for the Japanese subtitle to pick the sense with.
// Levels: krdict's own (초급 = TOPIK 1-2, 중급 3-4, 고급 5-6), each split in two by how often the word is seen in subtitles, the more frequent
// half the lower level: 초급 A1 / A2, 중급 B1 / B2, 고급 C1 / C2. A word krdict gives no level takes the level of the word it is made from
// with 하다 되다 시키다 스럽다 롭다 히 (사랑하다 that of 사랑), else 0 (rare). A headword in several entries takes its lowest.
import {registerHooks} from 'node:module';
import {readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {gzipSync, gunzipSync} from 'node:zlib';

// lib imports without the .ts the browser build does not need
registerHooks({resolve(spec, ctx, next) {
  try { return next(spec, ctx); } catch (e) { if (spec.startsWith('.')) return next(spec + '.ts', ctx); throw e; }
}});
const {senseRow} = await import('../lib/gloss.ts');

const here = (p: string) => new URL('../' + p, import.meta.url);
const [dir, unihan] = process.argv.slice(2);
if (!unihan) throw new Error('usage: node tools/gloss-ko.ts <data> <unihan>');

const un = (s: string) => s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const feat = (s: string, a: string) => un(s.match(new RegExp(`<feat att="${a}" val="([^"]*)"`))?.[1] ?? '');
const POS: Record<string, string> = {명사: 'n', '의존 명사': 'n', 대명사: 'n', 수사: 'n', 동사: 'v', '보조 동사': 'v', 형용사: 'a', '보조 형용사': 'a', 부사: 'b', 감탄사: 'i', 관형사: 'x'};
const BAND: Record<string, number> = {초급: 1, 중급: 3, 고급: 5};
const joyo = new Set([...readFileSync(`${unihan}/Unihan_OtherMappings.txt`, 'utf8').matchAll(/^U\+([0-9A-F]+)\tkJoyoKanji\t/gm)].map(m => String.fromCodePoint(parseInt(m[1]!, 16))));
if (joyo.size < 2136) throw new Error(`kJoyoKanji: ${joyo.size} kanji`);
const plain = (s: string) => [...s].every(c => !/\p{Script=Han}/u.test(c) || joyo.has(c));
/** 「いっぱいだ【一杯だ】。…」 → 一杯だ: the first word, its written form (the first of 【A・B】) unless it has a rare kanji, else its reading. */
const shortJa = (ja: string) => {
  const first = ja.replace(/\t/g, '').trim().split('。')[0]!.trim(), m = first.match(/^([^【]*)【([^】」]*)/);
  const read = (m ? m[1]! : first).split('・')[0]!, form = m?.[2]!.split('・')[0];
  return (form && plain(form) ? form : read).replace(/[;\t|]/g, ',').trim();
};
/** Every word of the equivalent: 「きょういくかてい【教育課程】。きょうかかてい【教科課程】。カリキュラム」 → 教育課程 教科課程 カリキュラム. */
const allJa = (ja: string) => ja.replace(/\t/g, '').split(/[。、,;|]/).flatMap(x => {
  const m = x.trim().match(/^([^【]*)【([^】」]*)/);
  return m ? m[2]!.split('・') : [x.trim()];
}).filter(Boolean);

// headwords a subtitle's word is almost only a misreading of (lib/gloss.ts koLemmas): the copula 인 as 이다 "carry on the head", 그런 그럼 as 그르다,
// 누가 누군지 (누구) as 누 누다, 에서 as 에다, 저게 as 절다, 이게 as 일다, 에서 as 에, -ㄹ 테니까 -ㄹ 리 as 테 리, 폰 as 포,
// and the rare words a frequent form is spelled as (난 나는 as 欄, 건 것은 as 件, 뭘, 가 as 端, 본 보다's as 本, 가면 가다's as 仮面); left out of the pack (OPUS ja-ko's most frequent hard words, 2026-12-31)
const MISREAD = new Set(['이다', '그르다', '누', '누다', '에다', '에', '절다', '일다', '테', '리', '포', '난', '건', '뭘', '가', '본', '가면']);
const freq = new Map<string, number>();
for (const l of readFileSync(`${dir}/freq/ko_full.txt`, 'utf8').split('\n')) { const [w, n] = l.split(' '); if (w && n) freq.set(w, +n); }

interface E {w: string; band: number; hom: number; seen: number; senses: {pos: string; g: string; words: string[]}[]}
const entries: E[] = [];
for (const f of readdirSync(`${dir}/krdict/xml/`).filter(f => f.endsWith('.xml'))) for (const e of readFileSync(`${dir}/krdict/xml/${f}`, 'utf8').split('<LexicalEntry ').slice(1)) {
  const head = e.split('<Sense ')[0]!, w = feat(head.split('<Lemma>')[1] ?? '', 'writtenForm'), pos = POS[feat(head, 'partOfSpeech')];
  if (!pos || feat(head, 'lexicalUnit') !== '단어' || !/^[가-힣]+$/.test(w) || MISREAD.has(w)) continue;
  const forms = [...head.matchAll(/val="활용" \/>\s*<feat att="writtenForm" val="([^"]*)"/g)].map(m => un(m[1]!));
  const senses = e.split('<Sense ').slice(1).flatMap(s => {
    if (/한글 자모 .*의 이름/.test(feat(s, 'definition'))) return []; // 얘 as the letter ㅒ's name イェ: subtitles say it for 이 아이
    const q = s.split('<Equivalent>').find(x => x.includes('val="일본어"')), ja = q ? feat(q, 'lemma') : '', g = shortJa(ja);
    return g ? [{pos, g, words: allJa(ja)}] : [];
  });
  if (!senses.length) continue;
  const seen = Math.max(freq.get(w) ?? 0, ...forms.map(f => freq.get(f) ?? 0), pos === 'v' || pos === 'a' ? freq.get(w.slice(0, -1)) ?? 0 : 0);
  entries.push({w, band: BAND[feat(head, 'vocabularyLevel')] ?? 0, hom: +feat(head, 'homonym_number') || 0, seen, senses});
}
// what subtitles say all the time and krdict has no Japanese for: the contracted pronouns (얘 is only the letter ㅒ there),
// 왜냐하면's contraction 왜냐면 (else read as 외다), 이리 "this way" (its sense has no Japanese, so only おおかみ was left)
for (const [w, g, pos, band] of [['얘', 'この子', 'n', 1], ['걔', 'あの子', 'n', 1], ['쟤', 'あの子', 'n', 1], ['왜냐면', 'なぜなら', 'b', 1], ['이리', 'こっちへ', 'b', 3]] as const)
  entries.push({w, band, hom: 0, seen: freq.get(w) ?? 0, senses: [{pos, g, words: [g]}]});

// each band's more frequent half takes the lower level
const level = new Map<E, number>();
for (const b of [1, 3, 5]) {
  const inBand = entries.filter(e => e.band === b).sort((x, y) => y.seen - x.seen);
  inBand.forEach((e, i) => level.set(e, b + (i < inBand.length / 2 ? 0 : 1)));
}
const byWord = new Map<string, E[]>();
for (const e of entries) (byWord.get(e.w) ?? byWord.set(e.w, []).get(e.w)!).push(e);
const DERIVED = /(하다|되다|시키다|스럽다|롭다|히)$/;
const lv = (e: E): number => level.get(e) ?? (DERIVED.test(e.w) ? Math.min(9, ...(byWord.get(e.w.replace(DERIVED, '')) ?? []).map(x => level.get(x) ?? 9)) : 9);
const rows = [...byWord].map(([w, es]) => {
  es.sort((x, y) => lv(x) - lv(y) || y.seen - x.seen || x.hom - y.hom);
  const top = Math.min(...es.map(lv));
  const senses = new Map<string, {pos: string; words: string[]}>(); // one sense per `pos:gloss`, the words of all of them
  for (const {pos, g, words} of es.flatMap(e => e.senses)) { const k = `${pos}:${g}`; senses.set(k, {pos, words: [...senses.get(k)?.words ?? [], ...words]}); }
  return `${w}\t${top === 9 ? 0 : top}\t${[...senses].map(([k, x]) => senseRow(x.pos, k.slice(2), x.words)).join(';')}`;
}).sort();
const text = rows.join('\n') + '\n', gz = gzipSync(text, {level: 9});
if (gunzipSync(gz).toString() !== text) throw new Error('read back differs');
writeFileSync(here('assets/gloss/ko-ja.tsv.gz'), gz);
const count = (l: number) => rows.filter(r => r.split('\t')[1] === String(l)).length;
console.error(`${rows.length} words (${[1, 2, 3, 4, 5, 6, 0].map(l => `${l}: ${count(l)}`).join(', ')}), ${gz.length} B`);
