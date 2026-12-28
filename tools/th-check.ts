// How well lib/th.ts agrees with Wiktionary's Thai readings (WikiPron tha_thai_broad, CC BY-SA), used for checking only. The data of tools/th-dict.ts's header, in one folder:
//   tha_thai_broad.tsv, th_50k.txt     Run: node tools/th-check.ts <that folder> [N = 5000]
// (a) For WikiPron's words (those in the subtitle phrases of the frequency list first, most used first; the top N, then all): the rules alone (thSpell, the word read as one) against any of WikiPron's readings, then the whole
//     path of the extension (cut, exception table, rules). The 20 commonest differences of the rules alone from the closest reading, with one word each. (b) tools/th-gold.tsv: word TAB IPA TAB kana, checked in full.
import {readFileSync} from 'node:fs';
import {parseThData, thCut, thReadText, thRuby, thSpell} from '../lib/th.ts';

const dir = process.argv[2], N = +(process.argv[3] ?? 5000);
if (!dir) throw new Error('usage: node tools/th-check.ts <folder with tha_thai_broad.tsv and th_50k.txt> [N]');
const rd = (p: string) => readFileSync(new URL(`../assets/th/${p}`, import.meta.url), 'utf8');
const data = parseThData(rd('words.txt'), rd('exc.tsv'));
const WORD = /^[\u0E01-\u0E2E\u0E30-\u0E3A\u0E40-\u0E45\u0E47-\u0E4E]+$/;
const wp = new Map<string, string[]>();
for (const l of readFileSync(`${dir}/tha_thai_broad.tsv`, 'utf8').split('\n')) {
  const [w, ipa] = l.split('\t');
  if (w && ipa && w.length > 1 && WORD.test(w)) (wp.get(w) ?? wp.set(w, []).get(w)!).push(ipa);
}
const freq = new Map<string, number>();
for (const l of readFileSync(`${dir}/th_50k.txt`, 'utf8').split('\n')) {
  const i = l.lastIndexOf(' '), phrase = l.slice(0, i), n = +l.slice(i + 1);
  if (!phrase || !n || phrase === 'เธ' || (phrase.match(/เ[ธน]/g) ?? []).length > 1) continue;
  for (const run of phrase.match(/[\u0E01-\u0E2E\u0E30-\u0E3A\u0E40-\u0E4E]+/g) ?? []) for (const w of thCut(run, data)) freq.set(w, (freq.get(w) ?? 0) + n);
}
const order = [...wp.keys()].sort((a, b) => (freq.get(b) ?? 0) - (freq.get(a) ?? 0) || (a < b ? -1 : 1));
const seen = order.filter(w => freq.has(w)).length;
const pct = (x: number, n: number) => n ? (100 * x / n).toFixed(1) + '%' : '-';

// the differences of two phone lists (edit script, substitutions and gaps)
function diff(a: string[], b: string[]): string[] {
  const d = Array.from({length: a.length + 1}, (_, i) => Array.from({length: b.length + 1}, (_, j) => i ? (j ? 0 : i) : j));
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i]![j] = Math.min(d[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1), d[i - 1]![j]! + 1, d[i]![j - 1]! + 1);
  const ops: string[] = [];
  for (let i = a.length, j = b.length; i || j;) {
    if (i && j && d[i]![j] === d[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)) { if (a[i - 1] !== b[j - 1]) ops.push(`${a[i - 1]} -> ${b[j - 1]}`); i--; j--; }
    else if (i && d[i]![j] === d[i - 1]![j]! + 1) { ops.push(`${a[i - 1]} -> (none)`); i--; }
    else { ops.push(`(none) -> ${b[j - 1]}`); j--; }
  }
  return ops;
}

for (const [label, n] of [[`top ${N}`, N], ['all', order.length]] as const) {
  const ws = order.slice(0, n);
  let rulesOk = 0, allOk = 0, unreadable = 0, noKana = 0;
  const kinds = new Map<string, {n: number; ex: string}>();
  for (const w of ws) {
    const rs = wp.get(w)!, mine = thSpell(w)?.join(' ') ?? null;
    if (mine !== null && rs.includes(mine)) rulesOk++;
    else {
      if (mine === null) unreadable++;
      const best = mine === null ? null : rs.map(r => diff(mine.split(' '), r.split(' '))).reduce((m, o) => o.length < m.length ? o : m);
      for (const op of best ?? ['(rules cannot read it)']) { const k = kinds.get(op) ?? {n: 0, ex: w}; k.n++; kinds.set(op, k); }
    }
    if (thRuby(w, data).some(x => !x.syl.length)) noKana++;
    const full = thReadText(w, data);
    if (full !== null && rs.includes(full)) allOk++;
  }
  console.log(`${label}: ${ws.length} WikiPron words (${label === 'all' ? `${seen} of them occur in the frequency list` : 'most used first'}): rules alone equal one of WikiPron's readings ${rulesOk} = ${pct(rulesOk, ws.length)} (rules cannot read ${unreadable}); with the exception table ${allOk} = ${pct(allOk, ws.length)}; words that get no kana (some part unreadable) ${noKana}`);
  if (label === `top ${N}`) {
    console.log('  20 commonest differences of the rules alone (count, rules -> WikiPron, one word):');
    for (const [k, v] of [...kinds].sort((a, b) => b[1].n - a[1].n).slice(0, 20)) console.log(`    ${v.n}\t${k}\t${v.ex}\t${thSpell(v.ex)?.join(' ')}\t| ${wp.get(v.ex)!.join(' | ')}`);
  }
}

// ---- (b) the gold table
const gold = readFileSync(new URL('./th-gold.tsv', import.meta.url), 'utf8').split('\n').filter(l => l && !l.startsWith('#')).map(l => l.split('\t') as [string, string, string]);
let bad = 0;
for (const [w, ipa, kana] of gold) {
  const mine = [thReadText(w, data), thRuby(w, data, false).flatMap(x => x.syl).map(s => s.kana).join(' ')];
  if (mine[0] !== ipa || mine[1] !== kana) { bad++; console.log(`  ${w}: ${mine[0]} / ${mine[1]} (gold ${ipa} / ${kana})`); }
}
console.log(`(b) tools/th-gold.tsv: ${gold.length} words, equal ${gold.length - bad} = ${pct(gold.length - bad, gold.length)}`);
