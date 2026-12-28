// How well lib/vi.ts agrees with Wiktionary's Hanoi Vietnamese IPA (WikiPron vie_latn_hanoi_narrow, CC BY-SA), used for checking only (nothing of it is shipped). Fetch into a folder outside the repo:
//   vie_latn_hanoi_narrow.tsv  https://github.com/CUNY-CL/wikipron/blob/master/data/scrape/tsv/vie_latn_hanoi_narrow.tsv
//   vi_50k.txt                 https://github.com/hermitdave/FrequencyWords/blob/master/content/2018/vi/vi_50k.txt
// Run: node tools/vi-check.ts <that folder>
// (a) WikiPron's reading of each one-syllable headword, turned into kana with the table of research_notes/kana-vi.md (onset rows, vowels by column, endings; the tone Chao -> the line of viLine),
//     against viKana's output (with the tone line), for the syllables of the frequency list in order. (b) tools/vi-gold.tsv: hand-checked kana and tone of frequent syllables.
import {readFileSync} from 'node:fs';
import {viKana, viLine} from '../lib/vi.ts';

const dir = process.argv[2];
if (!dir) throw new Error('usage: node tools/vi-check.ts <folder with vie_latn_hanoi_narrow.tsv and vi_50k.txt>');
const freq = readFileSync(`${dir}/vi_50k.txt`, 'utf8').split('\n').filter(Boolean).map(l => { const [w, n] = l.split(' '); return [w!, +n!] as const; });

// ---- WikiPron's IPA -> kana. Rows by onset; vowel columns a i u e o; ə (â) is the a column, əː (ơ) the o column
const R = (s: string) => s.split(' ');
const ROW: Record<string, string[]> = {
  ɓ: R('バ ビ ブ ベ ボ'), k: R('カ キ ク ケ コ'), x: R('カ キ ク ケ コ'), 't͡ɕ': R('チャ チ チュ チェ チョ'), z: R('ザ ジ ズ ゼ ゾ'), ɗ: R('ダ ディ ドゥ デ ド'), ɣ: R('ガ ギ グ ゲ ゴ'), ŋ: R('ガ ギ グ ゲ ゴ'),
  h: R('ハ ヒ フ ヘ ホ'), l: R('ラ リ ル レ ロ'), m: R('マ ミ ム メ モ'), n: R('ナ ニ ヌ ネ ノ'), ɲ: R('ニャ ニ ニュ ニェ ニョ'), f: R('ファ フィ フ フェ フォ'),
  s: R('サ シ ス セ ソ'), t: R('タ ティ トゥ テ ト'), tʰ: R('タ ティ トゥ テ ト'), v: R('ヴァ ヴィ ヴ ヴェ ヴォ'), p: R('パ ピ プ ペ ポ'), '': R('ア イ ウ エ オ'),
};
const V: Record<string, [number, string]> = { // vowel -> [column, kana]
  'aː': [0, 'ア'], a: [0, 'ア'], 'ə': [0, 'ア'], 'əː': [4, 'オ'], 'ɛ': [3, 'エ'], e: [3, 'エ'], i: [1, 'イ'], 'ï': [1, 'イ'], 'ɔ': [4, 'オ'], o: [4, 'オ'], u: [2, 'ウ'], 'ʊ': [2, 'ウ'], 'ɨ': [2, 'ウ'],
};
const CODA: Record<string, string> = {m: 'ム', n: 'ン', 'ŋ': 'ン', 'ŋ͡m': 'ン', 'ŋ̟': 'ン', 'k̚': 'ㇰ', 'k̟̚': 'ㇰ', 'k͡p̚': 'ㇰ', 't̚': 'ㇳ', 'p̚': 'ㇷ\u309A'};
const TONE: Record<string, number> = {'˧˧': 0, '˨˩': 1, '˧˦': 2, '˧˩': 3, '˦ˀ˥': 4, '˧˨': 5};
const fromIpa = (ipa: string): string | null => {
  const ph = ipa.split(' ');
  const tone = TONE[ph.find(p => /^[˥˦˧˨˩ˀ]+$/.test(p)) ?? ''];
  if (tone === undefined) return null;
  const body = ph.slice(0, ph.findIndex(p => /^[˥˦˧˨˩ˀ]+$/.test(p)));
  let i = 0;
  if (body[i] === 'ʔ') i++;
  let on = '';
  if (body[i] && ROW[body[i]!] && body[i] !== '') { on = body[i]!; i++; }
  let w = false;
  if (body[i] === 'w' && V[body[i + 1] ?? '']) { w = true; i++; }
  const nuc: string[] = [];
  while (body[i] && V[body[i]!]) nuc.push(body[i++]!);
  if (!nuc.length) return null;
  let kana = '';
  const col = on === 'k' || !'aːaɛ'.includes(nuc[0]![0]!) ? 2 : 4; // w: o before a ɛ (hoa hoe), else u (huy, thuê, qu always u)
  // Hanoi o ô before ng c is written a/ə + w + ŋ͡m / k͡p̚; ê before nh ch is written ə j + ŋ̟ / k̟̚; w + i + ə is uyê (Nguyễn グエン: the y is not written)
  const tail = body.slice(i), rounded = /^(w)$/.test(tail[0] ?? '') && /^(ŋ͡m|k͡p̚)$/.test(tail[1] ?? '') && /^(a|ə)$/.test(nuc.at(-1)!);
  const eh = nuc.length === 1 && nuc[0] === 'ə' && tail[0] === 'j' && /^(ŋ̟|k̟̚)$/.test(tail[1] ?? '');
  if (rounded) nuc[nuc.length - 1] = 'o';
  if (eh) { nuc[0] = 'e'; tail.shift(); }
  if (w && nuc[0] === 'i' && nuc[1] === 'ə' && tail.length) nuc.splice(0, 2, 'e'); // ê after the u: uyê -> ウエ (closed syllables only: khuya クイア)
  const f = V[nuc[0]!]!;
  kana = ROW[on]![w ? col : f[0]]! + (w ? f[1] : '');
  const rest = nuc.slice(1);
  const coda = tail.filter((p, j, a) => !((p === 'w' && /^(ŋ͡m|k͡p̚)$/.test(a[j + 1] ?? ''))));
  for (const r of rest) { // iə uə ɨə: open syllable ia ua ưa -> ア, closed iê uô ươ -> エ オ オ
    const closed = coda.length > 0;
    kana += r === 'ə' ? (closed ? (f[0] === 1 ? 'エ' : f[0] === 2 ? 'オ' : 'ア') : 'ア') : V[r]![1];
  }
  for (const c of coda) {
    if (c === 'j') kana += 'イ';
    else if (c === 'w') kana += /^(aː|ɛ)$/.test(nuc.at(-1)!) ? 'オ' : 'ウ';
    else if (CODA[c]) kana += CODA[c];
    else if (c !== 'ʔ') return null;
  }
  return viLine(kana, tone);
};

const wp = new Map<string, string>();
for (const l of readFileSync(`${dir}/vie_latn_hanoi_narrow.tsv`, 'utf8').split('\n')) {
  const [w, p] = l.split('\t');
  if (!w || !p || /[\s]/.test(w)) continue;
  const k = w.normalize('NFC').toLowerCase();
  if (!wp.has(k) && !wp.has(w)) wp.set(k, p);
}

const pct = (x: number, n: number) => n ? (100 * x / n).toFixed(1) + '%' : '-';
const groups: [string, number][] = [['top 500', 500], ['top 2,000', 2000], ['top 10,000', 10000], ['all 50,000', 50000]];
const bad: string[] = [];
const ipaBad: string[] = [];
let ipaN = 0, ipaOk = 0;
let types = 0, ok = 0, tokens = 0, tokOk = 0, noRef = 0, noKana = 0;
const acc = groups.map(() => ({n: 0, ok: 0}));
freq.forEach(([w, n], rank) => {
  const ipa = wp.get(w.normalize('NFC').toLowerCase());
  if (!ipa || ipa.split(' ').filter(p => /^[˥˦˧˨˩ˀ]+$/.test(p)).length !== 1 || !/[aăâeêioôơuưy]/i.test(w)) { noRef++; return; } // a letter name (t c n), or a reading of more than one syllable (ok ch ha)
  const ref = fromIpa(ipa);
  if (ref === null) { noRef++; return; }
  const mine = viKana(w)[0]?.kana;
  if (!mine) noKana++;
  types++; tokens += n;
  const mineIpa = viKana(w)[0]?.ipa;
  if (mineIpa) { ipaN++; if (mineIpa === ipa.replaceAll(' ', '')) ipaOk++; else ipaBad.push(`${w}\t${n}\t${mineIpa}\t${ipa.replaceAll(' ', '')}`); }
  const same = mine === ref;
  if (same) { ok++; tokOk += n; } else bad.push(`${w}\t${n}\t${mine ?? '(no ruby)'}\t${ref}\t${ipa}`);
  groups.forEach(([, lim], gi) => { if (rank < lim) { acc[gi]!.n++; if (same) acc[gi]!.ok++; } });
});
console.log(`(a) one-syllable frequency-list entries with a WikiPron reading that maps to kana: ${types} (left out: no WikiPron reading, a letter name or a reading of more than one syllable, or a symbol not in the table: ${noRef}; viKana gave no ruby for ${noKana})`);
groups.forEach(([g], gi) => console.log(`  ${g}: ${acc[gi]!.n} syllables, kana + tone line equal ${acc[gi]!.ok} = ${pct(acc[gi]!.ok, acc[gi]!.n)}`));
console.log(`  by tokens (weighted by the list's counts): ${tokOk} / ${tokens} = ${pct(tokOk, tokens)}`);
console.log(`  IPA (viKana's ipa = WikiPron's phones joined, tone included) for the ${ipaN} of them viKana reads: equal ${ipaOk} = ${pct(ipaOk, ipaN)}`);
console.log('\n20 differing syllables by frequency (word, count, viKana, WikiPron-derived, WikiPron IPA):');
for (const l of bad.slice(0, 20)) console.log('  ' + l.replace(/[\uE000\u2061\u2062]/g, c => ({'\uE000': '<', '\u2061': '^', '\u2062': '~'})[c]!));
console.log('\n20 differing IPA by frequency (word, count, viKana, WikiPron):');
for (const l of ipaBad.slice(0, 20)) console.log('  ' + l);

// ---- (b) the gold table: word TAB kana TAB tone (0 ngang, 1 huyền, 2 sắc, 3 hỏi, 4 ngã, 5 nặng)
const gold = readFileSync(new URL('./vi-gold.tsv', import.meta.url), 'utf8').split('\n').filter(l => l && !l.startsWith('#')).map(l => l.split('\t') as [string, string, string]);
const goldBad = gold.filter(([w, kana, t]) => viKana(w)[0]?.kana !== viLine(kana, +t));
console.log(`\n(b) tools/vi-gold.tsv: ${gold.length} syllables, equal ${gold.length - goldBad.length} = ${pct(gold.length - goldBad.length, gold.length)}`);
for (const [w, kana, t] of goldBad) console.log(`  ${w} ${viKana(w, false)[0]?.kana} (gold ${kana}, tone ${t})`);
