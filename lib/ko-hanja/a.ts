// Listing the hanja words an eojeol can start with, and keeping native words and verb forms as they are (the spike's method A,
// ~/src/ko-hanja-spike/methods/a-dict.ts, with combo.ts's aCand). The particle and ending lists are written by hand; the words come from krdict.
import type {KoHanjaData} from './data.ts';

export type Ent = [out: string, rank: number, flags: string]; // rank 0 beginner .. 3 none; flags: n noun a adverb h 하다 d 되다 s 스럽다 r 롭다 i 히 t 시키다 g 드리다 v + native verb, b bound noun, p a title
export interface VP {pre: string; ends: string[] | null; rank: number; lem: string} // ends null: anything may follow

// ---- Hangul letters ----
const S0 = 0xac00;
export const dec = (s: string): [number, number, number] => { const c = s.charCodeAt(0) - S0; return [Math.floor(c / 588), Math.floor(c / 28) % 21, c % 28]; };
const com = (a: number, b: number, c: number) => String.fromCharCode(S0 + a * 588 + b * 28 + c);
const withJong = (w: string, j: number) => { const [a, b, c] = dec(w.slice(-1)); return c ? null : w.slice(0, -1) + com(a, b, j); };
const J = {n: 4, l: 8, m: 16, b: 17, ss: 20};

// ---- what follows a noun (particles, the copula) ----
export const PART = ['이', '가', '은', '는', '을', '를', '의', '에', '에서', '에게', '에게서', '한테', '한테서', '께', '께서', '로', '으로', '와', '과', '랑', '이랑',
  '도', '만', '까지', '부터', '보다', '처럼', '같이', '마다', '밖에', '뿐', '조차', '마저', '나', '이나', '든지', '이든지', '라도', '이라도', '요', '이요',
  '야', '아', '여', '이여', '쯤', '대로', '만큼', '더러', '서', '엔', '로서', '으로서', '로써', '으로써', '란', '이란', '이며', '며', '이면', '면', '인들', '이랑은', '하고',
  '까진', '에선', '에겐', '한텐', '보단', '론', '으론', '부턴', '서부터', '선']; // 까지는 에서는 … run in (때까진 때 + 까지는)
const COP = ['이다', '다', '이야', '야', '이에요', '예요', '이예요', '입니다', '입니까', '이고', '이지', '이죠', '죠', '이지만', '지만', '이네', '이네요', '네요', '이군', '이군요', '이구나', '구나',
  '이라', '라', '이라고', '라고', '이라서', '라서', '이라면', '라면', '이래', '래', '이래요', '래요', '인데', '인데요', '인가', '인가요', '인지', '인', '일', '일까', '일까요', '일지도', '일걸',
  '이었어', '였어', '이었다', '였다', '이었어요', '였어요', '이었지', '였지', '이었는데', '였는데', '이었던', '였던', '이었고', '였고', '이잖아', '잖아', '이잖아요', '잖아요', '이니까', '니까', '이니', '이냐', '냐',
  '이거든', '거든', '이거든요', '거든요', '이든', '이라니', '라니', '이라도', '이세요', '이십니다', '이시', '이셨', '이겠', '겠', '이지요', '지요', '이에', '이었습니다', '였습니다', '입니다만',
  '이라는', '라는', '이라며', '라며', '이래서', '래서', '이라니까', '라니까', '이라던', '라던', '이라도', '이었으면', '였으면', '이면서', '면서', '이어서', '여서', '이었나', '였나', '고']; // 고: 이고 after a vowel (고양이고)
export const PARTS = new Set<string>(['']);
// only 요 follows 이 가 은 는 을 를 의 도 and the vocatives (민국이는 is not 民國+이는)
const TERM = new Set(['이', '가', '은', '는', '을', '를', '의', '도', '요', '이요', '야', '아', '여', '이여', '나', '이나', '란', '이란', '며', '이며', '면', '이면']);
for (const a of PART) {
  PARTS.add(a); if (TERM.has(a)) { PARTS.add(a + '요'); continue; }
  for (const b of PART) { PARTS.add(a + b); if (!TERM.has(b)) for (const c of ['요', '은', '는', '도', '만']) PARTS.add(a + b + c); }
}
for (const c of COP) { PARTS.add(c); PARTS.add(c + '요'); }
const ADVREST = new Set(['', '요', '도', '은', '는', '만', '이라도', '라도', '이야', '야', '이지', '지', '입니다', '이에요', '예요', '이죠', '죠', '이고', '이네', '이다', '다', '이잖아']);
// derivational suffixes (flag -> how they start)
const DER: [string, string[]][] = [
  ['h', ['하', '해', '했', '한', '할', '함', '합', '하여', '당하', '당해', '당했', '당한', '받', '시키', '시켜', '시켰', '시킨', '시킬', '시킵', '드리', '드려', '드렸', '드린', '드릴', '드립']],
  ['n', ['답게', '답다', '다운', '다워', '같은', '같아', '같이', '같다', '같네', '같고', '같지']],
  ['d', ['되', '돼', '됐', '된', '될', '됨', '됩']], ['t', ['시키', '시켜', '시켰', '시킨', '시킬', '시킵']], ['g', ['드리', '드려', '드렸', '드린', '드릴', '드립']],
  ['s', ['스러', '스럽', '스런', '스레']], ['r', ['로우', '로워', '롭', '로운', '로이']], ['i', ['히']]];
export const NSUF = ['님', '들', '님들', '씨', '분', '측', '쪽', '끼리', '뿐']; // after a noun, before its particle; stay Hangul

// ---- native verb forms ----
// endings: "X+" anything starting with X, else exactly (요 may follow); "~X" the honorific 시 (a weaker reading: rank +2)
const VEND1 = ['고', '고서', '고는', '고도', '지', '지만+', '지요', '죠', '지도', '지는', '다', '다가', '다고', '다는', '다니', '다며', '는', '는데+', '는지', '는다+', '는대', '는구나', '는군',
  '니', '니까+', '냐', '냐고', '네', '나', '게', '기로', '기엔', '기에', '자', '자고', '자는', '거나', '거든+', '던', '던데', '도록', '든', '든지', '면', '며', '라', '라고', '소', '구나', '군',
  '길', '래', '대', '려고', '려면', '러', '겠+', '잖+', '더+', '습+', '~시+', '~셨+', '~셔+', '~세+', '~십+'];
const VEND_AO = ['', '서', '도', '야', '야지', '라', '다', '다가', '주+', '줘+', '줬+', '준', '줄', '줍+', '봐+', '보+', '봤+', '본', '볼', '버리+', '버려+', '버렸+', '있+', '놓+', '놔+', '놨+',
  '두+', '둬+', '뒀+', '져+', '지+', '졌+', '대+', '댔+', '야겠+'];
const VEND_N = ['니', '니까+', '면', '며', '러', '려고', '려면', '라', '라고', '~세+', '~셔+', '~시+', '~셨+', '~십+', '~실', '~신'];
const MERGE: Record<string, number> = {'8,0': 9, '13,4': 14, '20,4': 6, '11,4': 10, '0,0': 0, '4,4': 4, '1,4': 1, '5,4': 5, '18,4': 4}; // vowel + 아/어 contracted
function contract(ao: string): string[] {
  const out = [ao];
  if (ao.endsWith('하여')) out.push(ao.slice(0, -2) + '해');
  if (ao.length >= 2) {
    const [a1, b1, c1] = dec(ao.at(-1)!), [a0, b0, c0] = dec(ao.at(-2)!);
    if (a1 === 11 && c1 === 0 && c0 === 0 && (b1 === 0 || b1 === 4 || b1 === 6)) {
      const m = MERGE[`${b0},${b1 === 6 ? 4 : b1}`];
      if (m !== undefined) out.push(ao.slice(0, -2) + com(a0, m, 0));
    }
  }
  return out;
}
const END_J: [number, string[]][] = [
  [J.n, ['', '다', '다고', '다는', '다면', '다니', '다며', '대', '데+', '지', '지도', '가', '단다', '답니다']],
  [J.l, ['', '게', '까', '래', '려고', '지', '지도', '라', '께', '거야', '거예요', '거지', '거니', '걸']],
  [J.b, ['니다', '니까', '시다']], [J.m, ['']]];
const AOV = new Set([0, 4, 6, 9, 14, 1, 3, 5]); // ㅏ ㅓ ㅕ ㅘ ㅝ ㅐ ㅒ ㅔ
const isAO = (f: string) => !/(니|는|니다|은|운)$/.test(f) && dec(f.at(-1)!)[2] === 0 && AOV.has(dec(f.at(-1)!)[1]);
/** Adds a native verb (krdict rank, stem, its inflected forms) to the table of form starts, those `want` keeps. */
export function addVerb(VPRE: Map<string, VP[]>, rank: number, stem: string, forms: string[], want: (k: string) => boolean = () => true) {
  const lem = stem + '다';
  const add = (pre: string, ends: string[] | null) => { if (pre && want(pre)) (VPRE.get(pre) ?? VPRE.set(pre, []).get(pre)!).push({pre, ends, rank, lem}); };
  const addJong = (base: string) => { for (const [j, ends] of END_J) { const p = withJong(base, j); if (p) add(p, ends); } };
  add(stem, VEND1);
  for (const f of forms) {
    if (f.endsWith('니')) { const n = f.slice(0, -1); add(n, VEND_N); addJong(n); }
    else if (/[는은운]$/.test(f) || f.endsWith('니다') || f.endsWith('ㄴ')) add(f.endsWith('니다') ? f.slice(0, -2) : f, null);
  }
  for (const f of forms.filter(isAO).flatMap(contract)) { add(f, VEND_AO); const p = withJong(f, J.ss); if (p) add(p, null); }
  if (!forms.length) { // no forms in krdict (compound verbs): the regular ones
    const [, , c] = dec(stem.slice(-1));
    if (!c) addJong(stem);
    const ao = stem.endsWith('하') ? [stem + '여'] : [stem + '어', stem + '아'];
    for (const f of ao.flatMap(contract)) { add(f, VEND_AO); const p = withJong(f, J.ss); if (p) add(p, null); }
  }
}
/** The eojeol read as a native verb form: the lowest rank, 9 when it cannot be. */
export const verbRank = (d: KoHanjaData, body: string) => Math.min(9, ...verbReads(d, body).map(v => v.rank));
export function verbReads(d: KoHanjaData, body: string): {rank: number; lem: string}[] {
  const out: {rank: number; lem: string}[] = [];
  for (let i = 1; i <= body.length; i++) for (const vp of d.VPRE.get(body.slice(0, i)) ?? []) {
    const r = body.slice(i);
    if (vp.ends === null) { out.push({rank: vp.rank, lem: vp.lem}); continue; }
    for (const e0 of vp.ends) {
      const weak = e0[0] === '~', e = weak ? e0.slice(1) : e0;
      const ok = e.endsWith('+') ? r.startsWith(e.slice(0, -1)) : r === e || r === e + '요';
      if (ok) { out.push({rank: vp.rank + (weak ? 2 : 0), lem: vp.lem}); break; }
    }
  }
  return out;
}

// ---- the hanja words an eojeol can start with ----
export interface Cand {stem: string; rest: string; ents: Ent[]; how: 'n' | 'a' | 'd'}
/** The Hangul of an eojeol cut into a hanja stem and what follows, longest stem first. */
export function analyze(d: KoHanjaData, body: string): Cand[] {
  const out = analyze1(d, body, false);
  return out.length ? out : analyze1(d, body, true);
}
function analyze1(d: KoHanjaData, body: string, comp: boolean): Cand[] {
  const out: Cand[] = [];
  for (let i = body.length; i >= 1; i--) {
    const stem = body.slice(0, i), rest = body.slice(i);
    let ents = comp ? (i > 1 ? compound(d, stem) : undefined) : d.H.get(stem);
    if (!ents) continue;
    if (i === 1) { ents = ents.filter(e => !e[2].includes('b') || e[2].includes('nn')); if (!ents.length) continue; } // a one-syllable bound noun (명 名, 번 番) is not looked up
    let r2 = rest;
    for (const s of NSUF) if (rest.startsWith(s) && PARTS.has(rest.slice(s.length))) { r2 = ''; break; }
    if (PARTS.has(r2)) {
      let e = ents.filter(x => x[2].includes('n'));
      if (rest.startsWith('님') && e.some(x => x[2].includes('p'))) e = e.filter(x => x[2].includes('p')); // 과장님 is 課長
      if (e.length) out.push({stem, rest, ents: e, how: 'n'});
    }
    if (ADVREST.has(rest)) { const e = ents.filter(x => x[2].includes('a')); if (e.length) out.push({stem, rest, ents: e, how: 'a'}); }
    if (rest && verbRank(d, rest) < 9) { const e = ents.filter(x => x[2].includes('v')); if (e.length) out.push({stem, rest, ents: e, how: 'd'}); }
    for (const [fl, heads] of DER) if (heads.some(h => rest.startsWith(h))) {
      const e = ents.filter(x => x[2].includes(fl));
      if (e.length) { out.push({stem, rest, ents: e, how: 'd'}); break; }
    }
  }
  return out;
}
/** Hanja words of 2+ syllables in a row (국립대학교 = 국립+대학교): the best of each part. */
function compound(d: KoHanjaData, s: string): Ent[] | undefined {
  if (s.length < 4) return undefined;
  for (let i = s.length - 2; i >= 2; i--) {
    const a = d.H.get(s.slice(0, i))?.filter(x => x[2].includes('n')), b = d.H.get(s.slice(i))?.filter(x => x[2].includes('n')) ?? compound(d, s.slice(i));
    if (a?.length && b?.length && !d.N.has(s.slice(0, i)) && !d.N.has(s.slice(i))) {
      const ba = best(a), bb = best(b);
      return [[ba[0] + bb[0], Math.max(ba[1], bb[1]), 'n']];
    }
  }
  return undefined;
}
const best = (e: Ent[]) => [...e].sort((x, y) => x[1] - y[1])[0]!;

// ---- keeping native words ----
const NUM = /^(한|두|세|네|몇|다섯|여섯|일곱|여덟|아홉|열|스무|[일이삼사오육칠팔구십백천만]+)$/;
const ADNOM = (w: string) => { const h = w.replace(/[^가-힣]+$/, ''); if (!h) return false; const j = dec(h.at(-1)!)[2]; return j === J.n || j === J.l || /(는|던)$/.test(h); };
const FREQ_T = 0.5;
/** True when a native word or verb form wins over the hanja reading (the eojeol stays Hangul). */
export function nativeBlock(d: KoHanjaData, body: string, c: Cand, prev = '', lead = ''): boolean {
  const hr = Math.min(...c.ents.map(e => e[1]));
  if (c.stem.length === 1) { // one syllable: an easy hanja word with a particle or 하다, no native, verb or bound noun reading
    const vr1 = verbReads(d, body).filter(v => !(c.how === 'd' && v.lem.startsWith(c.stem)));
    if (hr > (c.how === 'd' ? 0 : 1) || (c.how !== 'd' && d.N.has(c.stem)) || vr1.length) return true;
    if (/[0-9]$/.test(prev) || NUM.test(prev) || /[0-9]/.test(lead)) return true; // a number and its counter (두 명, 3번) are right either way: left alone
  }
  const nr = d.N.get(c.stem); if (nr !== undefined && nr <= hr) return true;
  // a longer native or mixed headword starts the eojeol (반말하지's 반말, 밥상)
  for (let j = body.length; j > c.stem.length; j--) if (d.N.has(body.slice(0, j))) return true;
  // also a verb form: by rank, except a noun + particle whose unambiguous count beats the verb's by FREQ_T (남자 = 男子, not 남다+자)
  const vr = verbReads(d, body).filter(v => !(c.how === 'd' && c.stem.length === 1 && v.lem.startsWith(c.stem))); // 급해 is not kept by 급하다
  if (vr.length) {
    const nl = d.Fn.get(c.stem), vl = Math.max(...vr.map(v => d.Fv.get(v.lem) ?? -1));
    const freqNoun = c.how === 'n' && nl !== undefined && vl >= 0 && nl - vl >= FREQ_T;
    if (Math.min(...vr.map(v => v.rank)) <= hr && !freqNoun) return true;
  }
  // a native noun + particle (발로 = 발+로, 수도 = 수+도); a bound noun (수, 거, 데) only after an adnominal form
  for (let i = 1; i < body.length; i++) {
    const n = body.slice(0, i), r = d.N.get(n);
    if (r === undefined || r > hr || !PART.includes(body.slice(i))) continue;
    if (d.B.has(n) && !ADNOM(prev)) continue;
    return true;
  }
  return false;
}

const TITLE = /^(씨|오빠|누나|언니|형|형님|선배|선배님|군|양|님)([^가-힣]|$|[은는이가을를도한랑께의에])/;
/** Stems that look like names across the whole subtitle: vocatives (재석아, / 지수야!), X이가 / X이는 (민국이는), X 씨 / X 오빠. */
export function findNames(d: KoHanjaData, doc: string): Set<string> {
  const names = new Set<string>();
  for (const line of doc.split('\n')) {
    const ws = line.trim().split(/\s+/);
    ws.forEach((w, i) => {
      let m = w.match(/^[^가-힣]*([가-힣]+?)(아|야)([,!~…]|\.\.\.)/) ?? (i === 0 && ws.length > 1 ? w.match(/^[^가-힣]*([가-힣]+?)(아)$/) : null);
      if (m && (dec(m[1]!.slice(-1))[2] ? m[2] === '아' : m[2] === '야')) names.add(m[1]!);
      m = w.match(/^[^가-힣]*([가-힣]{2,})이(가|는|를|한테|도|만|하고|의)[^가-힣]*$/);
      if (m && dec(m[1]!.slice(-1))[2] && !d.H.has(m[1]! + '이')) names.add(m[1]!);
      if (i + 1 < ws.length && TITLE.test(ws[i + 1]!)) { const b = w.match(/^[^가-힣]*([가-힣]{2,3})[^가-힣]*$/); if (b) names.add(b[1]!); }
    });
  }
  return names;
}

// ---- combo.ts's aCand ----
const KI_NEXT = /^(싫|전|위해|위한|때문|바라|시작|좋|쉽|어렵|힘들|나름|십상|일쑤|마련|하|해|했|한다|그지|짝이)/; // after the nominal 기 (주기 싫어, 오기 전에)
const KI_BODY = /기(만|도|는|가|를|)$/;
export interface W {w: string; lead: string; body: string; tail: string; next: string; prev: string}
const P1 = /^의$/; // 가, 도 ... would make 소설가 (小說家) 小說+가: only 의
/** The hanja reading of an eojeol; null when it is a native word to keep, undefined when there is none. */
export function aCand(d: KoHanjaData, x: W, names: Set<string>): Cand | undefined | null {
  if (/[가-힣]/.test(x.tail)) return null;
  const cs = analyze(d, x.body);
  for (const c of cs) {
    if (c.how !== 'd' && (names.has(c.stem) || names.has(x.body))) return null;
    if (KI_BODY.test(x.body) && KI_NEXT.test(x.next.replace(/^[^가-힣]+/, '')) && verbRank(d, x.body.replace(KI_BODY, '') + '고') < 9) return null;
    if (nativeBlock(d, x.body, c, x.prev, x.lead)) return null;
    // the whole eojeol is one word (地球儀), but the stem one shorter with 의 as its particle (地球+의) is an easier word: the shorter
    if (c.rest === '' && c.stem.length >= 3) {
      const s = cs.find(e => e.stem.length === c.stem.length - 1 && e.how === 'n' && P1.test(e.rest));
      if (s && Math.min(...s.ents.map(e => e[1])) < Math.min(...c.ents.map(e => e[1])) && !nativeBlock(d, x.body, s, x.prev, x.lead)) return s;
    }
    return c;
  }
  return undefined;
}
