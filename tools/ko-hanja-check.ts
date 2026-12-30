// How well lib/ko-hanja/ puts hanja in: tools/ko-hanja-gold.tsv (the spike's 664 generated sentences, ~/src/ko-hanja-spike/gold, with their
// Japanese subtitle line), scored as the spike's eval/score.ts does. Run with node, which strips the types:
//   node tools/ko-hanja-check.ts [--errors] [--gold <gold.tsv> --docs <docs.json>]   (another table of the same columns, e.g. the spike's own with
//                                                                                    its real subtitle lines, kept out of this repository)
//   node tools/ko-hanja-check.ts --spike <spike folder> <hanja.txt word list>       writes test/ko-hanja-spike.tsv: the spike's combo.ts in the setup
//        of the first release on the gold lines (the folder is ~/src/ko-hanja-productize/spike, whose b/lib.ts reads B_HJ=list; the list is its out/hj-ja2.keep)
// Per eojeol: one to keep (the gold is the Korean, or allows it) is right when it comes out as the gold says, else a wrong conversion; one to
// convert is converted (the gold), left, partly converted (each char the Korean or the gold's), or mistaken. 誤変換率 = wrong conversions / to keep,
// 取り違え = mistaken / to convert, 変換率 = converted / to convert. Before comparing: NFKC and the variant pairs below folded.
import {readFileSync, writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {gunzipText, parseKoHanja} from '../lib/ko-hanja/data.ts';
import {convertLine} from '../lib/ko-hanja/convert.ts';
import {findNames} from '../lib/ko-hanja/a.ts';

const args = process.argv.slice(2), opt = (f: string) => args.includes(f) ? args[args.indexOf(f) + 1] : undefined;
const here = (p: string) => new URL(`../${p}`, import.meta.url).pathname;
const rows = readFileSync(opt('--gold') ?? here('tools/ko-hanja-gold.tsv'), 'utf8').trim().split('\n').filter(l => l[0] !== '#' && !l.startsWith('id\t')).map(l => {
  const c = l.split('\t'), gen = c.length === 8; // this repository's table has no source column
  const [id, split, category, ko, ja, gold, doc, line] = gen ? c : [c[0], c[1], c[3], c[4], c[5], c[6], c[7], c[8]];
  return {id: id!, split: split!, category: category!, ko: ko!, ja: ja!, gold: gold!, doc: doc!, line: +line!};
});
// a title's lines: from docs.json, or the gold rows of the doc in order
const docs: Record<string, string[]> = opt('--docs') ? JSON.parse(readFileSync(opt('--docs')!, 'utf8')) : {};
if (!opt('--docs')) for (const r of rows) (docs[r.doc] ??= [])[r.line] = r.ko;

if (opt('--spike')) {
  process.env = {...process.env, K_C: '0', K_CFORM: '0', K_ZHTAB: '0', K_HSKIP: '2', B_HJ: 'list', B_HJ_LIST: args[args.indexOf('--spike') + 2]!};
  const {convert} = await import(pathToFileURL(`${opt('--spike')}/methods/combo.ts`).href) as {convert: (ko: string, ctx: object) => string};
  const out = rows.map(r => {
    const d = docs[r.doc]!, ctx = (ja: string) => ({ja, prev: d.slice(Math.max(0, r.line - 2), r.line), next: d.slice(r.line + 1, r.line + 3), doc: d.join('\n')});
    return `${r.id}\t${convert(r.ko, ctx(r.ja))}\t${convert(r.ko, ctx(' '))}`; // ' ': a Japanese subtitle with nothing in this scene (the spike takes '' as none)
  });
  writeFileSync(here('test/ko-hanja-spike.tsv'), `# id TAB the spike's combo.ts output (K_C=0 K_CFORM=0 K_ZHTAB=0 K_HSKIP=2, hanja.txt words ja2) for tools/ko-hanja-gold.tsv, with its Japanese line TAB with an empty one; tools/ko-hanja-check.ts --spike\n${out.join('\n')}\n`);
  console.error(out.length, 'lines to test/ko-hanja-spike.tsv');
  process.exit(0);
}

const VAR = '祕秘 敎教 眞真 內内 淸清 靑青 硏研 産產 說説 稅税 戶戸 卽即 黃黄 强強 畵畫 爲為 僞偽 鄕郷 緖緒 旣既 槪概 絶絕 脫脱 銳鋭 悅悦 閱閲 麵麪 疏疎 痺痹 竝並 晩晚 溫温 綠緑 錄録 歲歳 步歩 每毎 飮飲 郞郎 敍叙 值値 尙尚 姬姫 冰氷 柹柿 揷插 顚顛 衆眾 奬獎 床牀 裏裡 鷄雞 濕溼 巖岩 回囘 冊册 砲礮 幷并';
const fold = new Map<string, string>();
for (const p of VAR.split(' ')) { const [a, ...r] = [...p]; for (const b of r) fold.set(b, a!); }
const norm = (s: string) => [...s.normalize('NFKC')].map(c => fold.get(c) ?? c).join('');
type Res = 'ok' | 'mis' | 'wrong' | 'part' | 'none';
function judge(ko: string, gold: string, out: string): ['keep' | 'conv', Res] {
  const alts = gold.split('|').map(norm), k = norm(ko), o = norm(out);
  if (alts.includes(k)) return ['keep', alts.includes(o) ? 'ok' : 'mis'];
  if (alts.includes(o)) return ['conv', 'ok'];
  if (o === k) return ['conv', 'none'];
  const oc = [...o], kc = [...k];
  return ['conv', alts.some(a => { const ac = [...a]; return ac.length === oc.length && oc.every((c, i) => c === kc[i] || c === ac[i]); }) ? 'part' : 'wrong'];
}
assert.deepEqual(judge('사기를', '詐欺를', '士氣를'), ['conv', 'wrong']);
assert.deepEqual(judge('전기차', '電氣車', '電氣차'), ['conv', 'part']);
assert.deepEqual(judge('영화', '映畵', '映畫'), ['conv', 'ok']);
assert.deepEqual(judge('중에', '중에|中에', '重에'), ['keep', 'mis']);

const t0 = performance.now();
const gz = (f: string) => gunzipText(new Uint8Array(readFileSync(here(`assets/ko/${f}.tsv.gz`))));
const d = await parseKoHanja({ko: await gz('ko'), hj: await gz('hj'), freq: await gz('freq'), chars: await gz('chars')});
console.log(`tables read in ${(performance.now() - t0).toFixed(0)} ms`);
const names = new Map(Object.entries(docs).map(([k, ls]) => [k, findNames(d, ls.join('\n'))]));
const zero = () => ({sent: 0, keep: 0, mis: 0, conv: 0, ok: 0, wrong: 0, part: 0, none: 0});
const stat: Record<string, ReturnType<typeof zero>> = {}, errors: string[] = [];
for (const r of rows) {
  const out = convertLine(d, r.ko, r.ja, names.get(r.doc)), ks = r.ko.split(/\s+/), gs = r.gold.split(/\s+/), os = out.split(/\s+/);
  for (const key of [`${r.split} ${r.category}`, `${r.split} ALL`]) {
    const s = stat[key] ??= zero();
    s.sent++;
    ks.forEach((k, i) => {
      const [cls, res] = judge(k, gs[i]!, os[i]!);
      if (cls === 'conv') { s.conv++; s[res as 'ok']++; } else { s.keep++; if (res === 'mis') s.mis++; }
      if (key.endsWith('ALL') && res !== 'ok' && res !== 'none') errors.push(`${r.id} ${res} ${k} → ${os[i]} (${gs[i]})\t${r.ko}\t${r.ja}`);
    });
  }
}
const pct = (a: number, b: number) => (b ? (100 * a / b).toFixed(1) : '-').padStart(5);
console.log('split category  lines  keep  誤変換率  convert  取り違え  変換率  部分  未変換');
for (const k of Object.keys(stat).sort((a, b) => a.localeCompare(b))) {
  const s = stat[k]!;
  console.log(`${k.padEnd(14)} ${String(s.sent).padStart(5)} ${String(s.keep).padStart(5)} ${pct(s.mis, s.keep)}    ${String(s.conv).padStart(5)}   ${pct(s.wrong, s.conv)}  ${pct(s.ok, s.conv)} ${pct(s.part, s.conv)} ${pct(s.none, s.conv)}`);
}
if (args.includes('--errors')) console.log(errors.join('\n'));
