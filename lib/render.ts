// Subtitle lines as DOM: the VTT's own ruby, or katakana ruby on English words (en-kana).
import {annotate, type Dict} from 'en-kana';
import type {Settings} from './settings';
import type {Cue} from './vtt';

// null: no kana (off, not English, or the dictionary not loaded yet)
export type KanaCtx = {dict: Dict; ranks: Map<string, number> | null} | null;

export function cueLines(c: Cue, s: Settings, k: KanaCtx): HTMLDivElement[] {
  if (k) return kanaLines(c, s, k);
  return c.lines.map(line => {
    const div = document.createElement('div');
    for (const seg of line) {
      if (seg.base === undefined) { div.append(seg.text); continue; }
      const ruby = document.createElement('ruby');
      const rt = document.createElement('rt');
      rt.textContent = seg.rt;
      ruby.append(seg.base, rt);
      div.append(ruby);
    }
    return div;
  });
}

// One cue: words get ruby with per-syllable stress levels; punctuation and unknown words stay plain.
function kanaLines(cue: Cue, s: Settings, {dict, ranks}: NonNullable<KanaCtx>): HTMLDivElement[] {
  const texts = cue.lines.map(line => line.map(seg => seg.text ?? seg.base).join('').replace(/\u2019/g, "'")); // I’m -> I'm, one word
  // CC sound descriptions like [laughs] are not speech: no kana, and not part of the sentence
  const SOUND = /\[[^\]]*\]/g;
  const words = annotate(texts.map(t => t.replace(SOUND, ' ')).join('\n'), dict, {link: s.link}); // one cue = one sentence context
  let wi = 0;
  return texts.map(text => {
    const div = document.createElement('div');
    for (const tok of text.match(/\[[^\]]*\]|[A-Za-z']+|[^A-Za-z'[]+|\[/g) || []) {
      const w = /^[A-Za-z']/.test(tok) ? words[wi++] : null;
      if (!w || !w.syllables) { div.append(tok); continue; }
      const ruby = document.createElement('ruby');
      const rt = document.createElement('rt');
      const top = Math.max(...w.syllables.map(x => x.level));
      const linked = w.link || words[wi - 2]?.link; // liaison changes these kana: always show them
      if (linked || !skipRuby(tok, top, s.skip, ranks)) {
        if (s.prep && w.prep) rt.append(span('prep', w.prep));
        for (const x of w.syllables) rt.append(span(`l${x.level}`, s.kana === 'lite' ? x.lite : x.kana));
      }
      ruby.className = `t${top}` + (w.link ? ' lk' : '');
      ruby.append(tok, rt);
      div.append(ruby);
    }
    return div;
  });
}

// Easy words get no kana (the empty rt keeps the line height): weak words, and the most basic words.
export function skipRuby(word: string, level: number, skip: number, ranks: Map<string, number> | null): boolean {
  if (skip >= 1 && level === 1) return true;
  const r = skip > 1 && ranks && ranks.get(word.toLowerCase());
  return !!r && r <= skip;
}

// Kana wider than its word would push the words apart: narrow it to the word's width, down to 70%.
export function squeeze(box: HTMLElement) {
  for (const ruby of box.querySelectorAll('ruby')) {
    const rt = ruby.querySelector('rt');
    if (!rt) continue;
    rt.style.display = 'none'; // the word box is as wide as its kana, so measure the word alone
    const base = ruby.getBoundingClientRect().width;
    rt.style.display = '';
    const w = rt.getBoundingClientRect().width;
    if (!base || w <= base) continue;
    const sc = Math.max(0.7, base / w);
    const sq = span('sq', '');
    sq.append(...rt.childNodes);
    sq.style.transform = `scaleX(${sc})`;
    sq.style.margin = `0 ${-w * (1 - sc) / 2}px`; // shrink the space it takes, not only how it looks
    rt.append(sq);
  }
}

export function span(cls: string, text: string) {
  const e = document.createElement('span');
  e.className = cls;
  e.textContent = text;
  return e;
}
