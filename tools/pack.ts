// Writes lib/packs/catalog.ts, the list of the language packs (dictionaries downloaded when a feature is turned on, lib/packs/install.ts):
//   node tools/pack.ts
// For each pack its files under assets/ with their size and SHA-256, and rev, made from those hashes: the code takes only the pack of its
// own rev, so a pack changes with the code that reads it. Run it whenever a pack's files change (test/packs.test.ts fails on a stale catalog),
// commit, and before the release that needs it push the tag pack-<id>-<rev> (jsDelivr and raw.githubusercontent.com serve the files from it).
import {createHash} from 'node:crypto';
import {readFileSync, writeFileSync} from 'node:fs';

const here = (p: string) => new URL('../' + p, import.meta.url);
const SOURCES = [
  // license: the attribution, shipped in the extension (wxt.config.ts) so it can be read before the download
  {id: 'ko-hanja', dir: 'assets/ko/', files: ['ko.tsv.gz', 'hj.tsv.gz', 'freq.tsv.gz', 'chars.tsv.gz'], license: 'licenses/ko.txt'},
  // the Japanese dictionary (pronpack's tools/ja-pack.sh); the engine that reads it, assets/ja/pronpack_ja.wasm, is in the extension, not in the pack
  {id: 'ja-accent', dir: 'assets/ja/', files: ['ja.bin'], license: 'licenses/ja.txt'},
  // the meanings under hard English words (tools/gloss-en.ts)
  {id: 'gloss-en-ja', dir: 'assets/gloss/', files: ['en-ja.tsv.gz'], license: 'licenses/gloss.txt'},
  // the meanings under hard Korean words (tools/gloss-ko.ts)
  {id: 'gloss-ko-ja', dir: 'assets/gloss/', files: ['ko-ja.tsv.gz'], license: 'licenses/gloss.txt'},
  // the meanings under hard Chinese words (tools/gloss-zh.ts)
  {id: 'gloss-zh-ja', dir: 'assets/gloss/', files: ['zh-ja.tsv.gz'], license: 'licenses/gloss.txt'},
];
const sha = (b: Uint8Array | string) => createHash('sha256').update(b).digest('hex');

/** The text of lib/packs/catalog.ts for the files as they are now. */
export function catalog(): string {
  const packs = Object.fromEntries(SOURCES.map(({id, dir, files, license}) => {
    const fs = files.map(name => { const b = readFileSync(here(dir + name)); return {name, bytes: b.length, sha256: sha(b)}; });
    return [id, {id, rev: sha(fs.map(f => `${f.name} ${f.sha256}\n`).join('')).slice(0, 12), dir, files: fs, license}];
  }));
  return `// Written by tools/pack.ts from the files under assets/: do not edit (test/packs.test.ts checks it against them).
import type {PackDef} from './store.ts';

export const PACKS: Record<string, PackDef> = ${JSON.stringify(packs, null, 2)};
`;
}

if (import.meta.main) writeFileSync(here('lib/packs/catalog.ts'), catalog());
