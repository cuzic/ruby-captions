// Checking a hanja reading against the Japanese subtitle, and the dictionary-only choice that stays on the safe side (the spike's method B,
// ~/src/ko-hanja-spike/methods/b/lib.ts and kana.ts). The particle and ending lists are written by hand; the words come from krdict and hanja.txt.
import type {KoHanjaData} from './data.ts';

export const isHangul = (c: string) => c >= '가' && c <= '힣';
/** A hanja and the forms a Japanese subtitle may write it in (shinjitai and other variants). */
const charSet = (d: KoHanjaData, c: string) => c + (d.variants.get(c.normalize('NFKC')) ?? '');

// ---- the Japanese subtitle ----
export interface Ja {s: string}
export const prepJa = (ja: string): Ja => ({s: ja.normalize('NFKC')});
// the hanja word in a row in the subtitle (variants allowed)
function jaHas(d: KoHanjaData, han: string, ja: Ja): boolean {
  const hs = [...han].map(c => charSet(d, c)), js = [...ja.s];
  outer: for (let i = 0; i + hs.length <= js.length; i++) {
    for (let k = 0; k < hs.length; k++) if (!hs[k]!.includes(js[i + k]!)) continue outer;
    return true;
  }
  return false;
}
const jaChars = (d: KoHanjaData, han: string, ja: Ja) => [...han].filter(c => [...charSet(d, c)].some(v => ja.s.includes(v))).length;
const jaGloss = (d: KoHanjaData, han: string, ja: Ja) => (d.gloss.get(han) ?? []).some(g => ja.s.includes(g));
// 'full' the hanja word itself, 'gloss' a Japanese word of its krdict glosses
function confirm(d: KoHanjaData, han: string, ja: Ja): 'full' | 'gloss' | undefined {
  if (jaHas(d, han, ja)) return 'full';
  if (jaGloss(d, han, ja)) return 'gloss';
}

// ---- cutting an eojeol ----
const PARTICLE = /^(은|는|이|가|을|를|에|에서|에게|께|의|도|만|로|으로|와|과|랑|이랑|하고|까지|부터|보다|처럼|이야|야|이다|이지|이죠|예요|이에요|요|인데|이고|이라|이라고|이라서|이나|나|든|이든|라도|이라도|밖에|마다|뿐|조차|이네|네|지|죠|이잖아|잖아)?$/;
const AFTER1 = /^(하|해|했|한|할|함|합|히|되|돼|됐|된|될|됨|시키|시켜|스러|스럽|스레|롭|로운|로워|내|냈|낸|낼|나|났|난|날)/; // what follows a one-syllable stem
const restOk = (rest: string) => PARTICLE.test(rest) || AFTER1.test(rest);
export const isParticle = (rest: string) => rest !== '' && PARTICLE.test(rest);
const endsLike = (d: KoHanjaData, r: string) => isParticle(r) || r !== '' && endsChain(d, r);

// body[pos..pos+n) may not become hanja when it is inside a longer krdict headword written partly in Hangul (정말 = 正말, 색깔, 자네)
function blocked(d: KoHanjaData, body: string[], pos: number, n: number): boolean {
  for (let m = n + 1; pos + m <= body.length; m++) {
    const info = d.krHan.get(body.slice(pos, pos + m).join(''));
    if (!info || info.full && !info.mixed) continue;
    if (info.gramRest && info.hanLen === n) continue;
    return true;
  }
  return false;
}

export interface Pick {n: number; han: string; how: 'full' | 'gloss' | 'part' | 'dict'}
/** The reading of the stretch from pos the Japanese subtitle confirms: full or gloss for the longest stretch; part when one reading shares the most hanja with it. */
export function pickJa(d: KoHanjaData, body: string[], pos: number, ja: Ja): Pick | undefined {
  const tail = body.slice(pos).join('').replace(/[^가-힣]+$/, '');
  if (isParticle(tail) || pos > 0 && AFTER1.test(tail)) return;
  let best: Pick | undefined, bestPart: Pick | undefined;
  for (let n = Math.min(d.maxLen, body.length - pos); n >= 1; n--) {
    const h = body.slice(pos, pos + n).join('');
    const cs = d.cand.get(h);
    if (!cs || blocked(d, body, pos, n)) continue;
    const rest = body.slice(pos + n).join('').replace(/[^가-힣]+$/, '');
    if (n === 1 && !(restOk(rest) || rest.length >= 2 && d.cand.has(rest))) continue;
    const bare1 = n === 1 && !rest; // a bare one-syllable word (차, 방, 본, 수): only a beginner or intermediate krdict word
    for (const c of cs) {
      if (bare1 && (d.level.get(h + ':' + c) ?? 0) < 2) continue;
      const how = confirm(d, c, ja);
      if (how && (!best || (how === 'full' && best.how !== 'full' && best.n === n))) best = {n, han: c, how};
    }
    if (best) return bestPart && bestPart.han.startsWith(best.han) ? bestPart : best;
    // shared hanja: not for a native krdict headword (가지), nor when the last hanja is not shared and the syllable reads as a particle (思考家)
    if (n >= 2 && !bestPart && !(d.krNative.has(h) && !d.krHan.get(h)!.full)) {
      const sc = cs.map(c => jaChars(d, c, ja)), mx = Math.max(...sc), c = cs[sc.indexOf(mx)]!;
      const lastOk = [...charSet(d, [...c].at(-1)!)].some(v => ja.s.includes(v)) || !endsLike(d, body.slice(pos + n - 1).join('').replace(/[^가-힣]+$/, ''));
      if (mx >= 1 && sc.filter(x => x === mx).length === 1 && lastOk) bestPart = {n, han: c, how: 'part'};
    }
  }
  return bestPart;
}

/** One eojeol: `pick` chooses a stretch from the start, then from where it ended (a compound). Returns the hanja picked and where, in code points of `e`. */
export function convertEojeol(e: string, pick: (body: string[], pos: number, raw: string) => Pick | undefined): {at: number; p: Pick}[] {
  const lead = [...(e.match(/^[^가-힣]*/)![0])].length, body = [...e].slice(lead), out: {at: number; p: Pick}[] = [];
  for (let pos = 0; ;) {
    const p = pick(body, pos, e);
    if (!p) return out;
    out.push({at: lead + pos, p});
    pos += p.n;
  }
}

// ---- native readings: a native verb stem + endings (가요, 주시는), a native noun + particle (배가) ----
const JUNG_C: Record<number, number> = {8: 9, 13: 14, 20: 6, 18: 4, 11: 10}; // ㅗ→ㅘ ㅜ→ㅝ ㅣ→ㅕ ㅡ→ㅓ ㅚ→ㅙ
/** A native verb stem and its last syllable contracted (하→해, 주→줘) or with ㄴ ㄹ ㅁ ㅂ ㅆ (한, 했); true for those (they may end the eojeol). */
export function stemForms(st: string): [string, boolean][] {
  const last = st.charCodeAt(st.length - 1) - 0xAC00, pre = st.slice(0, -1);
  if (last < 0 || last > 11171) return [[st, false]];
  const cho = Math.floor(last / 588), jung = Math.floor(last / 28) % 21, jong = last % 28, out: [string, boolean][] = [[st, false]];
  if (jong) return out;
  const syl = (c: number, j: number, t: number) => String.fromCharCode(0xAC00 + (c * 21 + j) * 28 + t), vs = [jung];
  if (cho === 18 && jung === 0) vs.push(1); else if (JUNG_C[jung] !== undefined) vs.push(JUNG_C[jung]!);
  for (const v of vs) { if (v !== jung) out.push([pre + syl(cho, v, 0), true]); for (const t of [4, 8, 16, 17, 20]) out.push([pre + syl(cho, v, t), true]); }
  return out;
}
const ENDS = ['요', '시', '셔', '셨', '세', '었', '았', '겠', '어', '아', '여', '야', '죠', '지요', '니다', '습니다', '세요', '셨어', '서', '라', '래', '오'];
const endsChain = (d: KoHanjaData, r: string): boolean => {
  if (r === '') return true;
  for (let k = Math.min(r.length, 5); k >= 1; k--) { const e = r.slice(0, k); if ((ENDS.includes(e) || d.ends.has(e)) && endsChain(d, r.slice(k))) return true; }
  return false;
};
/** The eojeol (Hangul, no marks) reads as a native verb stem + endings or a native noun + particle. */
export function nativeReading(d: KoHanjaData, word: string): boolean {
  for (let k = 1; k <= word.length; k++) {
    const p = word.slice(0, k), r = word.slice(k);
    if (d.nounN.has(p) && (r === '' || isParticle(r) || endsChain(d, r))) return true;
    if (d.vstem.has(p) && r !== '' && endsChain(d, r)) return true;
    if (d.vstem.has(p + '*') && endsChain(d, r)) return true;
  }
  return false;
}

// ---- the dictionary-only choice on the safe side ----
// krdict hanja words only (not hanja.txt's); none when krdict also has a native word so spelled; homographs are left alone.
export const krSino = (d: KoHanjaData, h: string) => (d.cand.get(h) ?? []).filter(c => d.level.has(h + ':' + c) && !d.altOf.has(h + ':' + c));
export function pickDict(d: KoHanjaData, body: string[], pos: number, ja: Ja | undefined, raw: string): Pick | undefined {
  const tail = body.slice(pos).join('').replace(/[^가-힣]+$/, '');
  if (isParticle(tail)) return;
  for (let n = Math.min(d.maxLen, body.length - pos); n >= 2; n--) {
    const h = body.slice(pos, pos + n).join('');
    const info = d.krHan.get(h);
    const sino = krSino(d, h);
    if (!sino.length || blocked(d, body, pos, n)) continue;
    if (d.krNative.has(h) || info?.mixed) return; // spelled like a native or mixed word: not without the subtitle
    if (pos > 0 && endsLike(d, body.slice(pos + n - 1).join('').replace(/[^가-힣]+$/, ''))) return; // 司會者가's 자가 is not 自家
    if (pos === 0 && nativeReading(d, tail)) return;
    if (pos > 0 && AFTER1.test(tail)) return;
    const rest = body.slice(pos + n).join('').replace(/[^가-힣]+$/, '');
    // names and loanwords: written in katakana in the subtitle (철수, チョルス), called (재석아,), with 씨
    if (ja && inKatakana(h, ja.s)) return;
    if (/^[아야]$/.test(rest) && /[,!]$/.test(raw) || rest.startsWith('씨')) return;
    // 위해 = 爲+해: the last syllable is 하다 / 되다 inflected after the stem of an "X 하다"
    if (/^[해했한할합돼됐된될]/.test(body[pos + n - 1]!) && d.krHan.get(body.slice(pos, pos + n - 1).join('') + '하다')?.gramRest) return;
    const lv = (c: string) => d.level.get(h + ':' + c) ?? 0;
    // before 하다 / 되다 only the readings krdict has with 하다 (苦戰했네, not 古典했네)
    const vb = /^(하|해|했|한|할|함|합|되|돼|됐|된|될|시키|시켜)/.test(rest) ? sino.filter(c => d.verbal.has(h + ':' + c)) : sino;
    if (vb.length !== 1) return;
    return {n, han: vb[0]!, how: 'dict'};
  }
}

// ---- names: the next eojeol is a title or kin word (씨, 오빠, 누나 ...) ----
const KIN = /^(씨|오빠|누나|언니|형|형님|선배|선배님|군|양|님|아저씨|아줌마|할머니|할아버지)([,.!?~]|이|가|는|은|를|을|한테|에게|도|랑|이랑|의)*[,.!?~]*$/;
export const beforeKin = (words: string[], i: number) => i + 1 < words.length && KIN.test(words[i + 1]!) && /^[^가-힣]*[가-힣]{2,3}[,.!?~]*$/.test(words[i]!);

// ---- a Hangul word written in katakana in the subtitle (names, loanwords): 철수 ↔ チョルス, 재석 ↔ ジェソク, 사인 ↔ サイン ----
// voiced and voiceless alike, ㄹ as the ラ row, ㅇ as ン
interface Mora {c: string; v: string; coda?: boolean}
const CHO = ['k', 'k', 'n', 't', 't', 'r', 'm', 'p', 'p', 's', 's', '', 'c', 'c', 'c', 'k', 't', 'p', 'h'];
const JUNG: [string, string][] = [['', 'a'], ['', 'e'], ['y', 'a'], ['y', 'e'], ['', 'o'], ['', 'e'], ['y', 'o'], ['y', 'e'], ['', 'o'], ['w', 'a'], ['w', 'e'], ['w', 'e'], ['y', 'o'], ['', 'u'], ['w', 'o'], ['w', 'e'], ['w', 'i'], ['y', 'u'], ['', 'u'], ['', 'i'], ['', 'i']];
const JONG = ['', 'k', 'k', 'k', 'n', 'n', 'n', 't', 'r', 'k', 'm', 'r', 'r', 'r', 'p', 'r', 'm', 'p', 'p', 't', 't', 'n', 't', 't', 'k', 't', 'p', 't'];
function hangulMora(w: string): Mora[] {
  const out: Mora[] = [];
  for (const ch of w) {
    const x = ch.charCodeAt(0) - 0xAC00;
    if (x < 0 || x > 11171) return [];
    const [g, v] = JUNG[Math.floor(x / 28) % 21]!;
    let c = CHO[Math.floor(x / 588)]!;
    if (c === '' && g) c = g;
    out.push({c, v});
    const t = JONG[x % 28]!;
    if (t) out.push({c: t, v: '', coda: true});
  }
  return out;
}
const KROW: Record<string, string> = {};
for (const [ks, c] of [['アイウエオ', ''], ['カキクケコガギグゲゴ', 'k'], ['サシスセソザジズゼゾ', 's'], ['タチツテトダヂヅデド', 't'], ['ナニヌネノ', 'n'], ['ハヒフヘホバビブベボパピプペポ', 'p'], ['マミムメモ', 'm'], ['ヤユヨ', 'y'], ['ラリルレロ', 'r'], ['ワヲ', 'w']] as const)
  [...ks].forEach((k, i) => (KROW[k] = c + 'aiueo'[i % 5]));
Object.assign(KROW, {'シ': 'ci', 'ジ': 'ci', 'チ': 'ci', 'ヂ': 'ci', 'ツ': 'cu', 'ハ': 'ha', 'ヒ': 'hi', 'フ': 'pu', 'ヘ': 'he', 'ホ': 'ho', 'ヴ': 'pu'});
const SMALL: Record<string, string> = {'ャ': 'a', 'ュ': 'u', 'ョ': 'o', 'ェ': 'e', 'ィ': 'i', 'ァ': 'a', 'ォ': 'o', 'ゥ': 'u'};
function kanaMora(s: string): Mora[] {
  const out: Mora[] = [];
  for (const k of s) {
    if (k === 'ー' || k === '・') continue;
    if (k === 'ン') { out.push({c: 'n', v: '', coda: true}); continue; }
    if (k === 'ッ') { out.push({c: 't', v: '', coda: true}); continue; }
    const sm = SMALL[k];
    if (sm && out.length) {
      const p = out[out.length - 1]!;
      if (p.v === 'i' && 'auo'.includes(sm)) { if (p.c === '') p.c = 'y'; p.v = sm; }
      else if (p.v === 'u' && p.c === '') { p.c = 'w'; p.v = sm; }
      else p.v = sm;
      continue;
    }
    const r = KROW[k];
    if (!r) continue;
    out.push({c: r.slice(0, -1), v: r.slice(-1)});
  }
  return out;
}
const vEq = (a: string, b: string) => a === b || a === 'o' && b === 'u' || a === 'u' && b === 'o' || a === 'e' && b === 'a';
const cEq = (a: string, b: string) => a === b || a === 'h' && b === 'p' || a === 'p' && b === 'h' || a === 's' && b === 'c' || a === 'c' && b === 's' || a === '' && 'yw'.includes(b) || b === '' && 'yw'.includes(a);
// h written from mora i of k (a final as ン ル ク ッ or a u-row kana)
function matchAt(h: Mora[], k: Mora[], i: number): boolean {
  let j = i;
  for (const m of h) {
    const x = k[j];
    if (!x) return false;
    if (m.coda) {
      if (x.coda ? (x.c === m.c || m.c === 'm' && x.c === 'n' || m.c === 't' || m.c === 'p' && x.c === 't' || m.c === 'k' && x.c === 't') : (cEq(m.c, x.c) && 'uoi'.includes(x.v))) { j++; continue; }
      if (m.c === 'n' || m.c === 'm' || m.c === 'k') continue; // ㅇ, ㄱ may be dropped
      return false;
    }
    if (x.coda || !cEq(m.c, x.c) || !vEq(m.v, x.v)) return false;
    j++;
  }
  return true;
}
/** The word (2+ syllables) is written in a katakana run of the subtitle. */
export function inKatakana(w: string, ja: string): boolean {
  if ([...w].length < 2) return false;
  const h = hangulMora(w);
  if (!h.length) return false;
  for (const run of ja.match(/[ァ-ヶー・]+/g) ?? []) {
    const k = kanaMora(run);
    for (let i = 0; i < k.length; i++) if (matchAt(h, k, i)) return true;
  }
  return false;
}
