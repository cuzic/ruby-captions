// The parallel subtitle lines tools/gloss-learn.ts and tools/gloss-prior.ts learn from, as [source line, Japanese line, title]:
//   <x>.json                 JSON lines {"text": source, "output": Japanese} (the HF en-ja head); no titles, each 1,000 lines counts as one
//   <base> (moses files)     OPUS OpenSubtitles <base>.<lang> / .ja / .ids, as unzipped (OpenSubtitles.en-ja, OpenSubtitles.ja-ko); v2024 has no .ids: ~/src/gloss-eval/ids2024.ts makes it
//                            the title is the year/id of the .ids path (en/1993/107290/123.xml.gz → 1993/107290)
// skip: a file of titles to leave out, one a line (the titles a test of the pack is scored on: ~/src/gloss-eval/sets).
import {readFileSync} from 'node:fs';

export function readPairs(lang: string, src: string, skip?: string): [string, string, string][] {
  if (src.endsWith('.json')) return readFileSync(src, 'utf8').split('\n').flatMap((l, i) => {
    try { const j = JSON.parse(l); return [[j.text, j.output, String(Math.floor(i / 1000))]]; } catch { return []; }
  });
  const ja = readFileSync(src + '.ja', 'utf8').split('\n'), ids = readFileSync(src + '.ids', 'utf8').split('\n');
  const col = ids[0]!.split('\t')[0]!.startsWith(lang + '/') ? 0 : 1, out = new Set(skip ? readFileSync(skip, 'utf8').split('\n').filter(Boolean) : []);
  return readFileSync(src + '.' + lang, 'utf8').split('\n').flatMap((s, i): [string, string, string][] => {
    const t = ids[i]?.split('\t')[col]?.split('/').slice(1, 3).join('/') ?? '';
    return out.has(t) ? [] : [[s, ja[i] ?? '', t]];
  });
}
