// Meanings under hard words (settings.gloss): a short Japanese gloss from the language pack gloss-<lang>-ja (gloss-en-ja: tools/gloss-en.ts),
// for a word whose CEFR level is the one chosen for its language (settings.glossLevel) or above. The first sense is the default one; the Japanese subtitle at
// the same time picks another (pickSense: the sense one of whose Japanese words, its cands, the Japanese line has).
import {NSUF, PARTS} from './ko-hanja/a';
import type {Cue} from './vtt';

// level 1 A1 .. 6 C2, 0 not in the lists (a rare word); cands: the sense's Japanese words as jaCands cuts them, to find in a Japanese line
export interface GlossEntry {level: number; senses: {pos: string; gloss: string; cands: string[]}[]}
export type GlossDict = Map<string, GlossEntry>;

/** The pack's text (`lemma TAB level TAB pos:gloss|cand|cand;...`), only the words `want` keeps. */
export function parseGloss(text: string, want: (lemma: string) => boolean = () => true): GlossDict {
  const d: GlossDict = new Map();
  for (const l of text.split('\n')) {
    const [w, lv, senses] = l.split('\t');
    if (!w || !senses || !want(w)) continue;
    d.set(w, {level: Number(lv), senses: senses.split(';').map(s => { const [g, ...cands] = s.slice(2).split('|'); return {pos: s.slice(0, 1), gloss: g!, cands}; })});
  }
  return d;
}

const CONS = /([bcdfghjklmnpqrstvwxz])\1$/;
/** The dictionary forms an English word may be, most likely first (the word itself, then the -s, -ed, -ing, -er, -est ones and -'s). */
export function enLemmas(word: string): string[] {
  const w = word.toLowerCase().replace(/['’]s$/, ''), out = [w];
  const stem = (suf: string, ...adds: string[]) => {
    if (!w.endsWith(suf) || w.length - suf.length < 2) return;
    const b = w.slice(0, -suf.length);
    // a one-syllable stem with an undoubled consonant after one vowel is the e-form's (scared scare, hoped hope: scar and hop double it, scarred
    // hopped); a longer one is not (severed sever, not severe)
    for (const a of /^[^aeiou]*[aeiou][^aeiouwxy]$/.test(b) ? [...adds].reverse() : adds) out.push(b + a);
    if (CONS.test(b)) out.push(b.slice(0, -1)); // stopped -> stop
  };
  stem('ies', 'y'); if (/(s|x|z|ch|sh|o)es$/.test(w)) stem('es', ''); if (!/ss$/.test(w)) stem('s', ''); // boxes box, but hopes is hope's, not hop's
  stem('ied', 'y'); stem('ed', '', 'e');
  stem('ing', '', 'e');
  stem('ier', 'y'); stem('iest', 'y'); stem('er', '', 'e'); stem('est', '', 'e');
  return [...new Set(out)];
}

const S0 = 0xac00, syl = (c: number, v: number, j: number) => String.fromCharCode(S0 + c * 588 + v * 28 + j);
const jamo = (s: string): [number, number, number] => { const c = s.charCodeAt(0) - S0; return [Math.floor(c / 588), Math.floor(c / 28) % 21, c % 28]; };
const UNCONTRACT: Record<number, number> = {9: 8, 14: 13, 6: 20, 4: 18, 10: 11}; // 와→오 워→우 여→이 어→으 왜→외
/** The verb stems a start of a Korean eojeol may be: itself, without its ㄴ ㄹ ㅁ ㅂ ㅆ (간 갈 갔 → 가), and with 아/어 undone (해→하 봐→보 써→쓰),
 * 르 (몰라→모르), ㅂ (도와→돕), ㄷ (들→듣) and ㄹ-dropping (아→알) verbs read back. shortcut: no ㅅ (나아→낫) or ㅎ (하얀→하얗) verbs; add them if missed. */
function koStems(p: string): string[] {
  const pre = p.slice(0, -1), [c, v, j] = jamo(p.slice(-1)), out = [p];
  const bare = [4, 8, 16, 17, 20].includes(j) ? pre + syl(c, v, 0) : null;
  for (const f of bare ? [p, bare] : [p]) {
    const [fc, fv, fj] = jamo(f.slice(-1)), fpre = f.slice(0, -1), [pc, pv, pj] = fpre ? jamo(fpre.slice(-1)) : [-1, -1, -1], ppre = fpre.slice(0, -1);
    if (f !== p) out.push(f);
    if (fj) continue; // 꽉 is no 꼬 + 았: a contraction ends the syllable
    if (fc === 18 && fv === 1) out.push(fpre + '하'); // 해 → 하
    if (UNCONTRACT[fv] !== undefined) out.push(fpre + syl(fc, UNCONTRACT[fv]!, 0));
    if (fc === 5 && (fv === 0 || fv === 4) && pj === 8) out.push(ppre + syl(pc, pv, 0) + '르'); // 몰라 → 모르
    if (fc === 11 && (fv === 9 || fv === 14 || fv === 13) && pc >= 0 && pj === 0) out.push(ppre + syl(pc, pv, 17)); // 도와 추워 추우 → 돕 춥
  }
  if (j === 8) out.push(pre + syl(c, v, 7)); // 들 → 듣
  if (!j || j === 4) out.push(pre + syl(c, v, 8)); // 아(는) 연 → 알 열; shortcut: not 압(니다) → 알, 겁(주려고) would be 걸다
  return out;
}
// how what follows a verb stem starts: endings (먹고 먹는 먹어), 시 for respect, and the verbs that help (먹어 봐, 가 버렸다)
const VERB_NEXT = '진오긴었았였다고지는니냐네나게기자거던도든면며라러려소구군길래대겠잖더습시셨셔세십어아여요서야음은을으께까죠주줘줬준줄줍봐보봤본볼버있놓놔놨두둬뒀져졌';
/** The dictionary forms a Korean eojeol may be, longest start first, a verb before a noun: the noun before its particles (사람들이 → 사람), the verb or adjective
 * whose form it is (했어요 → 하다). Many are not words: the dictionary keeps those that are. */
export function koLemmas(word: string): string[] {
  const out: string[] = [];
  for (let i = word.length; i >= 1; i--) {
    const p = word.slice(0, i), rest = word.slice(i);
    // the verb first: 가는 is 가다 more likely than 가 "edge" + 는
    // 께 까 follow a verb only as -ㄹ께 -ㄹ까 (할께, not 폐하께서 폐하다), and a stem in 하 is no word alone (폐하 陛下, 하 → 해)
    // 시 is followed by an ending (가시고 가셨다): one that ends the word is a name's (베시 캐시, not 베다 캐다)
    const verb = !rest ? !p.endsWith('하') : VERB_NEXT.includes(rest[0]!) && rest !== '시' && (!'께까'.includes(rest[0]!) || jamo(p.slice(-1))[2] === 8);
    if (verb) for (const st of koStems(p)) out.push(st + '다'); // 주역이 is not 주다 + 역이
    if (PARTS.has(rest) || NSUF.some(n => rest.startsWith(n) && PARTS.has(rest.slice(n.length)))) out.push(p);
    const [c, v, j] = jamo(p.slice(-1));
    if (!rest && (j === 4 || j === 8)) out.push(p.slice(0, -1) + syl(c, v, 0)); // 우린 뭘: 우리 뭐 with 는 를 run in
  }
  return [...new Set(out)];
}

// The dictionary forms a word of a language may be; a language without its own: the word in lower case
const LEMMAS: Record<string, (word: string) => string[]> = {en: enLemmas, ko: koLemmas};
export const lemmasOf = (lang: string) => LEMMAS[lang] ?? ((w: string) => [w.toLowerCase()]);
/** The headword of a word in the pack: the first of its dictionary forms there. In Korean the word itself unless it is a rare one (사기 fraud,
 * not 사다 + 기; but 난 is 나 + 는, not 난 欄), else the longest (koLemmas' order) but a rare verb last: a common word is more likely than the
 * rare verb its form can also be (내가 내 + 가, not 내가다 to take out; 우린 우리 + 는, not 우리다 to steep), but a noun krdict gives no level is
 * often common (미로의 미로 + 의, not 미 美 + 로의). */
export function headOf(word: string, d: GlossDict, lang: string): string | undefined {
  if (lang === 'ko') word = word.replace(/['’]/g, ''); // Korean quotes with them: 피해자가' is 피해자 + 가
  const lv = (l: string) => d.get(l)!.level || 9, rare = (l: string) => +(lv(l) === 9 && l.endsWith('다'));
  // a noun in 다 is no verb's form (최고책임자 is not 최다 最多 + 고책임자, 소도마이트라고 not 소다 曹達)
  const ls = lemmasOf(lang)(word).filter(l => d.has(l) && !(lang === 'ko' && /[^하]다$/.test(l) && !word.startsWith(l) && d.get(l)!.senses.every(s => s.pos === 'n')));
  if (lang !== 'ko') return ls[0];
  // a verb is no likelier than the easier noun of its stem (때까진 때 + 까지는, not 때다 to burn)
  const ls2 = ls.filter(l => !(l.endsWith('다') && ls.includes(l.slice(0, -1)) && lv(l.slice(0, -1)) < lv(l)));
  if (word.length === 2 && word[0] === '하' && ls.includes('하다') && (d.get(word)?.level || 9) >= 5) return '하다'; // 하진 하오 하지: 하다, not 夏至 午後
  const pick = d.get(word)?.level ? word : ls2.sort((a, b) => rare(a) - rare(b))[0]; // a stable sort: koLemmas' order otherwise
  // a hard 2-syllable noun ending as a verb ends is likelier the easiest verb's form (피고 피다 + 고, not 被告; 입지 입다, not 立場; 풀긴 풀다)
  // 는/를 run into a noun (우린 우리 + 는): the noun when it is easy, else the verb the word also is (지린 지리다, not 지리 地理; 넌 너, not 널다 干す);
  // 한 is 하다's (인한 인하다, not 인하 引下)
  const run = ls.find(l => l !== word && l.length === word.length && !/[다하]$/.test(l)), vb = ls.find(l => l.endsWith('다'));
  if (run && vb && !d.get(word)?.level) return lv(run) < 5 ? run : vb;
  const v = word[0] + '다';
  return /^.[고지긴]$/u.test(word) && pick && lv(pick) >= 5 && ls2.includes(v) && lv(v) <= 1 ? v : pick;
}

const I_ROW: Record<string, string> = {う: 'い', く: 'き', ぐ: 'ぎ', す: 'し', つ: 'ち', ぬ: 'に', ぶ: 'び', む: 'み', る: 'り'};
const ONBIN: Record<string, string> = {う: 'っ', つ: 'っ', る: 'っ', く: 'い', ぐ: 'い', ぬ: 'ん', ぶ: 'ん', む: 'ん', す: 'し'};
/** A Japanese word as the pieces to look for in a line: its stem without the ending that changes (食べる → 食べ, 美しい → 美し, 告訴する → 告訴,
 * 静かだ → 静か). A stem of one char would be found in other words (高い → 高 in 高校): the word itself, and for a verb its -i and -te stems
 * (書く → 書く 書き 書い; shortcut: 行く's 行っ is not made, nor 見る's 見た). One kana alone is dropped, and two hiragana (して より):
 * they are in too many lines. */
export function jaCands(word: string): string[] {
  const w = word.replace(/\(.*?\)|[〜~…]/g, '').trim(), m = /^(.+?)(する|だ|な|い|[うくぐすつぬぶむる])$/.exec(w);
  const out = !m ? [w] : [...m[1]!].length > 1 ? [m[1]!] : I_ROW[m[2]!] ? [w, m[1]! + I_ROW[m[2]!], m[1]! + ONBIN[m[2]!]] : [w];
  const tail = /^[^の]+の(.{2,})$/.exec(w)?.[1]; // 頭髪の生え際: the lines say 生え際
  return [...out, ...tail ? jaCands(tail) : []].filter(c => /\p{Script=Han}/u.test(c) || c.length > (/^[ぁ-ゟ]+$/.test(c) ? 2 : 1));
}

/** A sense as the packs write it (tools/gloss-*.ts): `pos:gloss|cand|...`, the cands of its Japanese words but the gloss itself (pickSense looks for it too). */
export const senseRow = (pos: string, gloss: string, words: string[]) => [`${pos}:${gloss}`, ...new Set(words.flatMap(jaCands))].filter((c, i) => !i || c !== gloss).join('|');

/** Which sense the Japanese lines at the time of the word mean: the only one with its gloss or a cand in `near` (the cues that overlap), else in `wide`
 * (with the cue before and after, for a line cut elsewhere). -1: none or more than one. */
export function pickSense(e: GlossEntry, near: string, wide: string): number {
  for (const t of [near, wide]) {
    const hit = e.senses.flatMap((s, i) => t.includes(s.gloss.replace(/\(.*?\)/g, '')) || s.cands.some(c => t.includes(c)) ? [i] : []);
    if (hit.length) return hit.length === 1 ? hit[0]! : -1;
  }
  return -1;
}

export type JaAt = {near: string; wide: string};
const GAP = 3;
const text = (c: Cue) => c.lines.map(l => l.map(seg => seg.text ?? seg.base).join('')).join(' ');
/** For each cue, the Japanese subtitle's lines at its time: near the cues that overlap it, wide those with the last one before and the first one
 * after, when within GAP seconds (a line cut elsewhere, not one of another scene). */
export function jaAround(cues: Cue[], ja: Cue[]): WeakMap<Cue, JaAt> {
  const js = [...ja].sort((a, b) => a.start - b.start);
  return new WeakMap(cues.map(c => {
    const over = js.filter(j => j.start < c.end && j.end > c.start), before = js.findLast(j => j.end <= c.start && j.end > c.start - GAP);
    const after = js.find(j => j.start >= c.end && j.start < c.end + GAP);
    const near = over.map(text).join(' ');
    return [c, {near, wide: [before, ...over, after].flatMap(j => j ? [text(j)] : []).join(' ')}];
  }));
}

/** The headwords of a line that have more than one sense: each word's first lemma in the pack; Chinese, without spaces, by the longest pack word
 * from each place (shortcut: not zh.ts's cut, which needs zh.bin; near enough to count with). */
function headwords(t: string, d: GlossDict, lang: string): string[] {
  const out: string[] = [];
  if (lang === 'zh') for (let i = 0; i < t.length;) {
    let n = 5;
    while (n > 1 && !d.has(t.slice(i, i + n))) n--;
    if (d.has(t.slice(i, i + n))) out.push(t.slice(i, i + n));
    i += n;
  }
  else for (const w of t.match(/[\p{L}\p{M}'’]+/gu) ?? []) { const l = headOf(w, d, lang); if (l) out.push(l); }
  return out.filter(l => d.get(l)!.senses.length > 1);
}
// Words subtitles capitalise that are not names (Oh, my God; Of course, Senator). shortcut: a short list from the dev set, grow it from misses
const TITLED = new Set('god lord devil heaven hell senator commander captain general president sir madam doctor father mother'.split(' '));
/** Over the whole title, the sense the Japanese subtitle picks for each headword most: picked at least twice, and in more than half of its picks.
 * Also the names of the title, as written with NAME (glossOf gives them none): a word capitalised in mid-sentence (after a letter, digit or comma)
 * and never in lower case (Stark, Walker, Finch; not God when a line has god). */
export function titleSenses(cues: Cue[], d: GlossDict, lang: string, at?: WeakMap<Cue, JaAt> | null): Map<string, number> {
  const picks = new Map<string, number[]>(), caps = new Set<string>(), lower = new Set<string>();
  for (const c of cues) for (const m of text(c).matchAll(/[\p{L}\p{M}'’]+/gu)) {
    const w = m[0].replace(/['’]s$/, '');
    if (w === w.toLowerCase()) lower.add(w);
    else if (w !== w.toUpperCase() && !TITLED.has(w.toLowerCase()) && /(?:[\p{L}\p{N},;]|\b(?:Mr|Mrs|Ms|Dr)\.)\s*$/u.test(m.input.slice(0, m.index))) caps.add(w); // not I, STUDER, ETA
  }
  const most = new Map<string, number>();
  for (const w of caps) if (!lower.has(w.toLowerCase())) most.set(w, NAME);
  if (at) for (const c of cues) for (const l of headwords(text(c), d, lang)) {
    const j = at.get(c)!, i = pickSense(d.get(l)!, j.near, j.wide);
    if (i < 0) continue;
    const n = picks.get(l) ?? picks.set(l, []).get(l)!;
    n[i] = (n[i] ?? 0) + 1;
  }
  for (const [l, n] of picks) {
    const all = n.reduce((a, b) => a + (b ?? 0), 0), top = n.reduce((t, x, i) => (x ?? 0) > (n[t] ?? 0) ? i : t, 0);
    if (n[top]! >= 2 && n[top]! * 2 > all) most.set(l, top);
  }
  return most;
}

/** In titleSenses' map, a name of the title (keyed as written; headwords are in lower case) */
const NAME = -1;
/** The gloss to show under the word, or null (not in the dictionary, or not harder than `upTo`, the highest level the viewer knows).
 * ja: the Japanese subtitle at the word's time (near, wide as pickSense), if the title has one; sure is then whether it picked the sense,
 * or the word has two senses at most (a guess there is right four times in five; pale pays only below five in eight).
 * most: titleSenses, the sense for a word the line does not pick (still not sure). */
export function glossOf(word: string, d: GlossDict, upTo: number, lang: string, ja?: JaAt, most?: Map<string, number>): {gloss: string; sure: boolean} | null {
  let l = headOf(word, d, lang), e = l && d.get(l), i = ja && e ? pickSense(e, ja.near, ja.wide) : -1;
  // the line says another form's sense and not the head's: that form (분해 悔しい 분하다, not 分解; 캔 缶, not 캐다)
  if (ja && e && i < 0) {
    const alt = lemmasOf(lang)(word).filter(x => x !== l && d.has(x) && pickSense(d.get(x)!, ja.near, ja.near) >= 0);
    if (alt.length === 1) [l, e, i] = [alt[0]!, d.get(alt[0]!)!, pickSense(d.get(alt[0]!)!, ja.near, ja.near)];
  }
  if (!e || most?.get(word.replace(/['’]s$/, '')) === NAME || e.level && e.level <= upTo) return null;
  return {gloss: e.senses[i >= 0 ? i : most?.get(l!) ?? 0]!.gloss.replace(/\(.*?\)/g, ''), sure: !ja || i >= 0 || e.senses.length <= 2 || most?.has(l!) === true}; // the note in brackets (振る(恋人を)) is for the full entry, not the ruby
}
