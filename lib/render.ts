// Subtitle lines as DOM: the VTT's own ruby, or katakana ruby on English words (en-kana) or Korean words (ko.ts).
import {annotate, plainHiragana, type Dict} from 'en-kana';
import {pua} from './pua';
import {isHangul, koKana} from './ko';
import {deKana, type DeData} from './de';
import {esKana} from './es';
import {itKana} from './it';
import {hiKana} from './hi';
import {idKana, type IdData} from './id';
import {viKana} from './vi';
import {thRuby, type ThData, type ThSyllable} from './th';
import {arKana, type ArData} from './ar';
import {frKana, type FrData} from './fr';
import {ptKana, type PtData} from './pt';
import {markTone, toneOf, zhKana, zhPinyin, zhSandhi, zhSegment, type ZhData} from './zh';
import {jaPieces, type JaAnalysis} from './ja';
import type {Lang} from './langs';
import type {KoHanjaData} from './ko-hanja/data';
import type {HanjaCue} from './ko-hanja/convert';
import {HANJA_LANG, hanjaGlyph} from './ko-hanja/glyph';
import * as Kana from './kana';
import {glossOf, lemmasOf} from './gloss';
import {levelOf, type Settings} from './settings';
import type {Cue} from './vtt';

// null: no kana (off, a language without any, or its data not loaded yet)
export type KanaCtx = Lang | null;

export function cueLines(c: Cue, s: Settings, k: KanaCtx): HTMLDivElement[] {
  const l = k?.lines(c, s);
  if (l) return l;
  // kana off: a Korean line still shows its hanja (they are for the meaning, the kana for the sound)
  if (!k && s.koHanja && Kana.hanja?.at.has(c)) return koLines(c, s, Kana.hanja, false);
  // kana off: an English or Korean line still shows its meanings. shortcut: a Chinese one does not (its words are cut with zh.bin, loaded
  // only for the pinyin); load it for the meanings too if wanted
  if (!k && s.gloss && Kana.gloss?.lang === 'en') return wordLines(c, EN_TOK, tok => /^[A-Za-z]/.test(tok), null, undefined, (el, tok) => glossed(el, tok, s, c));
  if (!k && s.gloss && Kana.gloss?.lang === 'ko') return koLines(c, s, null, false);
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

const PREP_HIRA: Record<string, string> = {ナ: 'な', ニ: 'に', ヌ: 'ぬ', ネ: 'ね', ノ: 'の'};

// One cue: words get ruby with per-syllable stress levels; punctuation and unknown words stay plain.
export function kanaLines(cue: Cue, s: Settings, {dict, ranks}: {dict: Dict; ranks: Map<string, number> | null}): HTMLDivElement[] {
  const texts = cue.lines.map(line => line.map(seg => seg.text ?? seg.base).join('').replace(/\u2019/g, "'")); // I’m -> I'm, one word
  // CC sound descriptions like [laughs] are not speech: no kana, and not part of the sentence
  const SOUND = /\[[^\]]*\]/g;
  const words = annotate(texts.map(t => t.replace(SOUND, ' ')).join('\n'), dict, {link: s.link, casualT: s.enCasualT, accent: s.enAccent}); // one cue = one sentence context
  let wi = 0;
  return texts.map(text => {
    const div = document.createElement('div');
    for (const tok of text.match(EN_TOK) || []) {
      const w = /^[A-Za-z']/.test(tok) ? words[wi++] : null;
      if (!w || !w.syllables) { div.append(w ? glossed(tok, tok, s, cue) : tok); continue; }
      const ruby = document.createElement('ruby');
      const rt = document.createElement('rt');
      const top = Math.max(...w.syllables.map(x => x.level));
      const linked = w.link || words[wi - 2]?.link; // liaison changes these kana: always show them
      if (linked || !skipRuby(tok, top, s.skip, ranks)) {
        const ipa = s.kana === 'ipa';
        if (s.prep && w.prep && !ipa) rt.append(span('prep', PREP_HIRA[w.prep] ?? w.prep)); // the ナ・ウ cue is kana only; l's cue (ナ row) is hiragana like l itself
        for (const x of w.syllables) rt.append(ipa ? span(`l${x.level}`, x.ipa) : simpleSpan(x));
      }
      ruby.className = `t${top}` + (w.link ? ' lk' : '');
      ruby.append(tok, rt);
      div.append(glossed(ruby, tok, s, cue));
    }
    return div;
  });
}
const EN_TOK = /\[[^\]]*\]|[A-Za-z']+|[^A-Za-z'[]+|\[/g;

// The CEFR level a viewer knows (1 A1 .. 6 C2): the one under the language's settings.glossLevel, from which words get their meaning.
const KNOWS = {a2: 1, b1: 2, b2: 3, c1: 4, c2: 5} as const;
// A word (el: it, with its kana ruby or not) with its meaning under it (settings.gloss, gloss.ts): the two stacked in a column (sw),
// the kana over the word, the meaning (gl) under it; gl unsure (paler) when the Japanese subtitle did not pick the sense (the one it picks most
// in the title, else the first).
function glossed<T extends HTMLElement | string>(el: T, word: string, s: Settings, cue: Cue): T | HTMLElement {
  const G = s.gloss && Kana.gloss, g = G && glossOf(word, G.d, KNOWS[levelOf(s, G.lang)], lemmasOf(G.lang), G.ja?.get(cue), G.most);
  if (!g) return el;
  const box = span('sw', '');
  box.append(el, span(g.sure ? 'gl' : 'gl unsure', g.gloss));
  return box;
}

// Split each line into tokens; a word token becomes <ruby>word<rt>spans</rt></ruby>, the rest (CC sounds like [laughs] too) stays plain.
// base: what the word shows, given its line and where it starts in it (UTF-16); re must match every char of the line.
// rt null: the word's base alone, no ruby. wrap: what the word (its ruby, or its base) is put in (glossed: its meaning under it).
function wordLines(cue: Cue, re: RegExp, isWord: (tok: string) => boolean, rt: ((tok: string) => HTMLElement[]) | null,
  base = (tok: string, _line: number, _at: number): HTMLElement => span('b', tok), wrap = (el: HTMLElement, _tok: string): HTMLElement => el): HTMLDivElement[] {
  return cue.lines.map((line, i) => {
    const div = document.createElement('div');
    const text = line.map(seg => seg.text ?? seg.base).join('');
    let at = 0;
    for (const tok of text.match(re) || []) {
      at += tok.length;
      if (!isWord(tok)) { div.append(tok); continue; }
      if (!rt) { div.append(wrap(base(tok, i, at - tok.length), tok)); continue; }
      const ruby = document.createElement('ruby');
      const r = document.createElement('rt');
      r.append(...rt(tok));
      ruby.append(base(tok, i, at - tok.length), r);
      div.append(wrap(ruby, tok));
    }
    return div;
  });
}

// Korean: each run of Hangul is a word; its kana is colored by the onset as said (aspirated / tense), the rhythm setting's colors.
// hanja (settings.koHanja, lib/ko-hanja/): a syllable the cue's conversion has a hanja for shows it, in the form chosen; the kana stays the Hangul's.
// kana false: no ruby, the hanja alone (settings.kana 'off'). A word in hanja gets its meaning too (settings.gloss).
export const koLines = (cue: Cue, s: Settings, hanja: {d: KoHanjaData; at: WeakMap<Cue, HanjaCue>} | null = null, kana = true) => {
  const h = hanja?.at.get(cue), wrap = (el: HTMLElement, tok: string) => glossed(el, tok, s, cue);
  return wordLines(cue, /\[[^\]]*\]|[가-힣]+|[^가-힣[]+|\[/g, tok => isHangul(tok[0]!), kana ? tok => koKana(tok, s.koSmall).map(x => span(x.cls, x.kana)) : null,
    !h ? undefined : (tok, line, at) => {
      const b = span('b', '');
      [...tok].forEach((ch, k) => { // Hangul syllables are one UTF-16 unit each
        const x = h.lines[line]?.[at + k], last = b.lastChild as HTMLElement | null;
        if (!x) b.append(ch);
        else if (last?.lang) last.textContent += hanjaGlyph(hanja!.d, x.ch, s.hanjaGlyph);
        else { const e = span('hj', hanjaGlyph(hanja!.d, x.ch, s.hanjaGlyph)); e.lang = HANJA_LANG[s.hanjaGlyph]; b.append(e); }
      });
      return b;
    }, wrap);
};

// German: each word gets kana by spelling rules (de.ts); the stressed syllable as a stressed one in English (l2), the rest dim (l1)
export const deLines = (cue: Cue, s: Settings, dict: DeData | null) =>
  wordLines(cue, /\[[^\]]*\]|[A-Za-zÄÖÜäöüß]+|[^A-Za-zÄÖÜäöüß[]+|\[/g, tok => /^[A-Za-zÄÖÜäöüß]/.test(tok),
    tok => deKana(tok, dict).map(x => span(`l${x.level}${x.cls && ' ' + x.cls}`, s.kana === 'ipa' ? x.ipa ?? x.kana : x.kana))); // IPA only for words in the dictionary

// Italian: kana by spelling rules (it.ts); l'amico joined; the stressed syllable l2, the rest l1
const IT = "A-Za-zÀÈÉÌÍÒÓÙÚàèéìíòóùú";
export const itLines = (cue: Cue, s: Settings) =>
  wordLines(cue, new RegExp(`\\[[^\\]]*\\]|[${IT}]+(?:['’][${IT}]+)*|[^${IT}[]+|\\[`, 'g'), tok => new RegExp(`^[${IT}]`).test(tok),
    tok => itKana(tok, {voiced: s.itVoiced}).map(x => span(`l${x.level}`, s.kana === 'ipa' ? x.ipa : x.kana)));

// Hindi: kana by spelling rules (hi.ts); Devanagari words only (Latin Hinglish, digits, । stay plain); weak words l1, the rest l2; retroflex rs, aspirated ka (only when s.hiAsp)
const HI = '\\u0900-\\u0963\\u200C\\u200D';
export const hiLines = (cue: Cue, s: Settings) =>
  wordLines(cue, new RegExp(`\\[[^\\]]*\\]|[${HI}]+|[^${HI}[]+|\\[`, 'g'), tok => new RegExp(`^[${HI}]`).test(tok),
    tok => hiKana(tok).map(x => { const cls = s.hiAsp ? x.cls : x.cls.replace('ka', '').trim(); return span(`l${x.level}${cls && ' ' + cls}`, s.kana === 'ipa' ? x.ipa : x.kana); }));

// Indonesian: kana by spelling rules (id.ts, e read from a table); Latin words, hyphenated reduplications (anak-anak) in one ruby; digits and [tertawa] stay plain; function words l1, the rest l2; ə underlined (rs)
// A word with a letter outside a-z (José) stays plain: the accented range is in the pattern only so that such a word is not cut at the accent.
const ID_W = '[A-Za-z\\u00C0-\\u024F]+(?:-[A-Za-z\\u00C0-\\u024F]+)*';
export const idLines = (cue: Cue, s: Settings, data: IdData | null) =>
  wordLines(cue, new RegExp(`\\[[^\\]]*\\]|${ID_W}|[^A-Za-z\\u00C0-\\u024F[]+|\\[`, 'g'), tok => /^[A-Za-z]+(-[A-Za-z]+)*$/.test(tok),
    tok => idKana(tok, data).map(x => span(`l${x.level}${x.cls && s.idSchwa ? ' ' + x.cls : ''}`, s.kana === 'ipa' ? x.ipa : x.kana)));

// Vietnamese: kana by spelling rules (vi.ts), one ruby per syllable; a word that is not a Vietnamese syllable (English, digits) and [cười] stay plain; the tone line only when s.viTone; ơ â ư underlined (rs); function words l1, the rest l2
const VI_L = 'A-Za-z\\u00C0-\\u024F\\u0300-\\u036F\\u1EA0-\\u1EF9';
const VI_W = `[${VI_L}]+(?:-[${VI_L}]+)*`; // a hyphenated word is one token (e-mail)
export const viLines = (cue: Cue, s: Settings) =>
  wordLines(cue, new RegExp(`\\[[^\\]]*\\]|${VI_W}|[^${VI_L}[]+|\\[`, 'g'), tok => viKana(tok).length > 0,
    tok => viKana(tok, s.viTone).map(x => span(`l${x.level}${x.cls && ' ' + x.cls}`, s.kana === 'ipa' ? x.ipa : x.kana)));

// Thai: the run of Thai letters is cut into words by the dictionary (th.ts), one ruby per word with a span per syllable (the word it cannot read stays plain); English, digits, ฯ and [หัวเราะ] stay plain;
// the tone line only when s.thTone; ɯ ɤ syllables underlined (rs); a syllable with an unwritten a l1, the rest l2
const TH_L = '\\u0E01-\\u0E2E\\u0E30-\\u0E3A\\u0E40-\\u0E4E';
export const thLines = (cue: Cue, s: Settings, data: ThData) => cue.lines.map(line => {
  const div = document.createElement('div');
  let prev: ThSyllable[] = []; // the last word's syllables, for a ๆ after a space (ดี ๆ)
  for (const tok of line.map(seg => seg.text ?? seg.base).join('').match(new RegExp(`\\[[^\\]]*\\]|[${TH_L}]+|[^${TH_L}[]+|\\[`, 'g')) || []) {
    if (!new RegExp(`^[${TH_L}]`).test(tok)) { div.append(tok); if (tok.trim()) prev = []; continue; }
    for (const w of thRuby(tok, data, s.thTone, prev)) {
      prev = w.syl;
      if (!w.syl.length) { div.append(w.text); continue; }
      const ruby = document.createElement('ruby'), rt = document.createElement('rt');
      rt.append(...w.syl.map(x => span(`l${x.level}${x.cls && ' ' + x.cls}`, s.kana === 'ipa' ? x.ipa : x.kana)));
      ruby.append(span('b', w.text), rt);
      div.append(ruby);
    }
  }
  return div;
});

// Arabic: kana from the spelling -> IPA table (ar.ts); words in Arabic script only (Latin, digits, ، ؟ and [ضحك] stay plain); function words l1, the rest l2;
// emphatic consonants rs, throat consonants ka (only when s.arThroat). No kana for a word the table lacks.
const AR = '\\u0621-\\u065F\\u0670';
export const arLines = (cue: Cue, s: Settings, data: ArData) =>
  wordLines(cue, new RegExp(`\\[[^\\]]*\\]|[${AR}]+|[^${AR}[]+|\\[`, 'g'), tok => new RegExp(`^[${AR}]`).test(tok),
    tok => arKana(tok, data).map(x => { const cls = s.arThroat ? x.cls : x.cls.replace('ka', '').trim(); return span(`l${x.level}${cls && ' ' + cls}`, s.kana === 'ipa' ? x.ipa : x.kana); }))
    .map(div => { div.dir = 'rtl'; return div; }); // a ruby is one box to the bidi algorithm: without dir the words of a line would run left to right

// French: kana from the IPA model (fr.ts); the last syllable stressed (l2); a nasal vowel gets the na class only when s.frNasal
export const frLines = (cue: Cue, s: Settings, data: FrData) =>
  wordLines(cue, /\[[^\]]*\]|[A-Za-zÀ-ÖØ-öø-ÿŒœ]+(?:['’-][A-Za-zÀ-ÖØ-öø-ÿŒœ]+)*|[^A-Za-zÀ-ÖØ-öø-ÿŒœ[]+|\[/g, tok => /^[A-Za-zÀ-ÖØ-öø-ÿŒœ]/.test(tok),
    tok => frKana(tok, data).map(x => { const cls = x.cls === 'na' && !s.frNasal ? '' : x.cls; return span(`l${x.level}${cls && ' ' + cls}`, s.kana === 'ipa' ? x.ipa : x.kana); }));

// Portuguese: kana from the IPA model (pt.ts); the stressed syllable by the spelling (l2); a nasal vowel gets the na class only when s.ptNasal
const PT = 'A-Za-zÀ-ÖØ-öø-ÿ';
export const ptLines = (cue: Cue, s: Settings, data: PtData) =>
  wordLines(cue, new RegExp(`\\[[^\\]]*\\]|[${PT}]+(?:['’-][${PT}]+)*|[^${PT}[]+|\\[`, 'g'), tok => new RegExp(`^[${PT}]`).test(tok),
    tok => ptKana(tok, data).map(x => { const cls = x.cls === 'na' && !s.ptNasal ? '' : x.cls; return span(`l${x.level}${cls && ' ' + cls}`, s.kana === 'ipa' ? x.ipa : x.kana); }));

// Chinese: pinyin (or, s.zhRuby kana with tone lines) on each word of a run of Han chars (CC-CEDICT words), written joined; a tone class (z1-z5) per syllable only when s.zhTone.
// Sandhi (一, 不) runs on the whole run, so it works across words; [ ] （ ） 【 】 stay plain; ' before a syllable that begins with a, o or e (xī'ān)
export function zhLines(cue: Cue, s: Settings, data: ZhData): HTMLDivElement[] {
  return cue.lines.map(line => {
    const div = document.createElement('div');
    for (const [i, part] of line.map(seg => seg.text ?? seg.base).join('').split(/(\[[^\]]*\]|（[^）]*）|【[^】]*】|\p{Script=Han}+)/u).entries()) {
      if (i % 2 === 0 || '[（【'.includes(part[0]!)) { div.append(part); continue; }
      const words = zhSegment(part, data), pys = zhSandhi(words, words.map(w => zhPinyin(w, data)), data);
      words.forEach((w, k) => {
        const ruby = document.createElement('ruby'), rt = document.createElement('rt');
        const ps = pys[k]!.filter(Boolean);
        rt.append(...ps.flatMap((p, j) => {
          if (s.zhRuby === 'kana' && p === 'r5' && j) return []; // erhua: ル is on the syllable before
          const tone = s.zhTone ? `z${toneOf(p)}` : '';
          if (s.zhRuby !== 'kana') return [span(tone, (j && /^[aoe]/.test(p) ? "'" : '') + markTone(p))];
          const x = zhKana(p, ps[j + 1] === 'r5' ? 'ル' : ''); // kana with the tone line; rs (retroflex initial) always on, it is an underline, not a color
          return [span(`${tone} ${x.cls}`.trim(), x.kana)];
        }));
        ruby.append(w, rt);
        div.append(glossed(ruby, w, s, cue));
      });
    }
    return div;
  });
}

// Japanese: the reading over each word with the pitch line over its kana (ja.ts), mora by mora as pronpack's web-ja: a line over each high
// mora (m h), a hook down after the downstep (f); a word whose accent type is not settled (u) dashed, without a hook. Punctuation stays plain.
export const jaLines = (cue: Cue, _s: Settings, analyze: (text: string) => JaAnalysis) => cue.lines.map(line => {
  const div = document.createElement('div'), text = line.map(seg => seg.text ?? seg.base).join('');
  for (const p of jaPieces(text, analyze(text))) {
    if (typeof p === 'string') { div.append(p); continue; }
    const ruby = document.createElement('ruby'), rt = document.createElement('rt');
    rt.append(...p.moras.map(m => span(`m${m.high ? ' h' : ''}${m.fall ? ' f' : ''}`, m.kana)));
    if (p.undecided) ruby.className = 'u';
    ruby.append(span('b', p.text), rt);
    div.append(ruby);
  }
  return div;
});

// Spanish: kana by spelling rules (es.ts); the stressed syllable as a stressed one in English (l2), the rest dim (l1)
export const esLines = (cue: Cue, s: Settings, spain: boolean) =>
  wordLines(cue, /\[[^\]]*\]|[A-Za-záéíóúüñÁÉÍÓÚÜÑ]+|[^A-Za-záéíóúüñÁÉÍÓÚÜÑ[]+|\[/g, tok => /^[A-Za-záéíóúüñÁÉÍÓÚÜÑ]/.test(tok),
    tok => esKana(tok, spain, {trill: s.esTrill}).map(x => span(`l${x.level}${x.cls && ' ' + x.cls}`, s.kana === 'ipa' ? x.ipa : x.kana)));

// Easy words get no kana (the empty rt keeps the line height): weak words, and the most basic words.
export function skipRuby(word: string, level: number, skip: number, ranks: Map<string, number> | null): boolean {
  if (skip >= 1 && level === 1) return true;
  const r = skip > 1 && ranks && ranks.get(word.toLowerCase());
  return !!r && r <= skip;
}

// Kana (or a meaning under the word) wider than its word would push the words apart: narrow it to the word's width, down to 70%.
export function squeeze(box: HTMLElement) {
  for (const ruby of box.querySelectorAll<HTMLElement>('ruby, .sw')) {
    const rt = ruby.querySelector<HTMLElement>(ruby.tagName === 'RUBY' ? 'rt' : ':scope > .gl');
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

// en-kana's simple kana of one syllable; a short stressed vowel before a voiced consonant has its kana (x.long) stretched ~1.5x (bad, bed, his),
// an Indian retroflex t d (x.rs) is underlined (rs, as Hindi's). Each run of characters with the same classes is one span.
function simpleSpan(x: {simple: string; long: [number, number] | null; rs?: [number, number][]; level: number}) {
  const t = [...(pua.ok ? x.simple : plainHiragana(x.simple))];
  const e = span(`l${x.level}`, '');
  const ranges: [string, [number, number]][] = [...(x.long ? [['lg', x.long] as [string, [number, number]]] : []), ...(x.rs ?? []).map(r => ['rs', r] as [string, [number, number]])];
  if (!ranges.length) { e.textContent = t.join(''); return e; }
  const cls = t.map((_, i) => ranges.filter(([, [a, b]]) => i >= a && i < b).map(([c]) => c).join(' '));
  for (let i = 0; i < t.length;) {
    let j = i + 1;
    while (j < t.length && cls[j] === cls[i]) j++;
    const s = t.slice(i, j).join('');
    e.append(cls[i] ? span(cls[i]!, s) : s);
    i = j;
  }
  return e;
}

export function span(cls: string, text: string) {
  const e = document.createElement('span');
  e.className = cls;
  e.textContent = text;
  return e;
}
