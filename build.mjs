// Builds the unpacked extension into dist/extension: static files copied, kana.js bundled with en-kana.
import {build} from 'esbuild';
import {cpSync, rmSync} from 'node:fs';
import {createRequire} from 'node:module';

const out = 'dist/extension';
const enKana = createRequire(import.meta.url).resolve('en-kana/package.json').replace(/package\.json$/, '');
rmSync(out, {recursive: true, force: true});
cpSync('extension', out, {recursive: true, filter: f => !f.endsWith('/kana.js')});
cpSync('assets/fonts', `${out}/fonts`, {recursive: true, filter: f => !f.endsWith('.md')});
cpSync(`${enKana}data/cmudict.dict`, `${out}/cmudict.dict`);
cpSync(`${enKana}data/cmudict.LICENSE`, `${out}/licenses/cmudict.txt`);
cpSync('assets/ngsl/ngsl.txt', `${out}/ngsl.txt`);
cpSync('assets/ngsl/LICENSE.txt', `${out}/licenses/ngsl.txt`);
await build({entryPoints: ['extension/kana.js'], bundle: true, format: 'iife', target: 'chrome111', outfile: `${out}/kana.js`, legalComments: 'none'});
console.log(`built ${out}`);
