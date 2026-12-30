// Is each target language done? Registry entry, unit test, E2E case, README section (docs/languages.md §11). Exit 1 if anything is missing.
import {existsSync, readFileSync} from 'node:fs';

const NAMES: Record<string, string> = {es: 'スペイン語', fr: 'フランス語', zh: '中国語', it: 'イタリア語', pt: 'ポルトガル語', hi: 'ヒンディー語', ar: 'アラビア語', id: 'インドネシア語', vi: 'ベトナム語', th: 'タイ語', ja: '日本語'};
const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const langs = read('lib/langs.ts'), e2e = read('e2e/ruby-captions.spec.ts');
const headings = read('README.md').split('\n').filter(l => l.startsWith('#'));

let bad = 0;
for (const [code, name] of Object.entries(NAMES)) {
  const missing = [
    !langs.includes(`code: '${code}'`) && 'registry',
    !existsSync(new URL(`../test/${code}.test.ts`, import.meta.url)) && 'unit test',
    !e2e.includes(`lang: '${code}'`) && 'E2E',
    !headings.some(h => h.includes(name)) && 'README',
  ].filter(Boolean);
  if (missing.length) bad++;
  console.log(`${code} ${name}: ${missing.length ? 'missing ' + missing.join(', ') : 'OK'}`);
}
process.exit(bad ? 1 : 0);
