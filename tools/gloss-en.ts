// The English → Japanese meaning dictionary (the language pack gloss-en-ja, read by lib/gloss.ts). Run with node:
//   node tools/gloss-en.ts <olp-en-cefrj>
//   <olp-en-cefrj>  a checkout of https://github.com/openlanguageprofiles/olp-en-cefrj (cefrj-vocabulary-profile-1.5.csv,
//                   octanove-vocabulary-profile-c1c2-1.0.csv)
// From assets/gloss/en-ja.glosses.tsv (`lemma TAB pos:gloss;pos:gloss`, the senses in the order subtitles use them) it writes
// assets/gloss/en-ja.tsv.gz: `lemma TAB level TAB pos:gloss;...`, level the word's CEFR-J level (1 A1 .. 6 C2, 0 not in the lists;
// a word in several parts of speech takes its lowest). The levels stand for the Japanese school years: A1+A2 is about what junior high
// school leaves (2,356 words), B1 what high school adds (4,530 in all).
import {readFileSync, writeFileSync} from 'node:fs';
import {gzipSync, gunzipSync} from 'node:zlib';

const here = (p: string) => new URL('../' + p, import.meta.url);
const dir = process.argv[2];
if (!dir) throw new Error('usage: node tools/gloss-en.ts <olp-en-cefrj>');

const LV: Record<string, number> = {A1: 1, A2: 2, B1: 3, B2: 4, C1: 5, C2: 6};
const level = new Map<string, number>();
for (const f of ['cefrj-vocabulary-profile-1.5.csv', 'octanove-vocabulary-profile-c1c2-1.0.csv']) {
  const [head, ...rows] = readFileSync(`${dir}/${f}`, 'utf8').trim().split('\n');
  const col = head!.split(',').indexOf('CEFR');
  for (const r of rows) {
    const cells = r.split(','), lv = LV[cells[col]!]; // the headword and level columns have no quoted commas
    if (!lv) throw new Error(`${f}: no level in ${r}`);
    for (const w of cells[0]!.split('/').map(w => w.trim().toLowerCase())) if (w) level.set(w, Math.min(level.get(w) ?? 9, lv));
  }
}

const rows = readFileSync(here('assets/gloss/en-ja.glosses.tsv'), 'utf8').trim().split('\n').map(l => {
  const [w, senses, ...rest] = l.split('\t');
  if (!w || !senses || rest.length || !senses.split(';').every(s => /^[nvaibpcx]:\S/.test(s))) throw new Error(`bad row: ${l}`);
  return `${w}\t${level.get(w) ?? 0}\t${senses}`;
});
const text = rows.join('\n') + '\n', gz = gzipSync(text, {level: 9});
if (gunzipSync(gz).toString() !== text) throw new Error('read back differs');
writeFileSync(here('assets/gloss/en-ja.tsv.gz'), gz);
console.error(`${rows.length} words, ${gz.length} B`);
