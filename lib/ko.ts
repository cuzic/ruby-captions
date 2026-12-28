// Korean (Hangul) to katakana, by how a word sounds: the standard pronunciation's main sound changes, then kana the way
// Japanese listeners hear it (Ogawa 2012): a plain stop inside a word is voiced (ガ), a tense or aspirated one after a vowel
// takes ッ (アッカ; not ㅋ), a final ㄱ/ㅂ before most consonants is ッ, ㅁ before a lip sound is ン.
// Not covered (need a dictionary): tensing in Sino-Korean words (문법 [문뻡]), ㄴ insertion (집안일), ㅢ as the particle 의 (에).
// research_notes/ko-kana-prior-work.md lists the notations this follows and where it parts from them.

export type KoSyllable = {kana: string; cls: '' | 'ka' | 'kt'}; // cls: the onset as said: ka aspirated, kt tense

const ONSETS = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const VOWELS = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ';
const CODAS = ['', 'ㄱ', 'ㄲ', 'ㄱㅅ', 'ㄴ', 'ㄴㅈ', 'ㄴㅎ', 'ㄷ', 'ㄹ', 'ㄹㄱ', 'ㄹㅁ', 'ㄹㅂ', 'ㄹㅅ', 'ㄹㅌ', 'ㄹㅍ', 'ㄹㅎ', 'ㅁ', 'ㅂ', 'ㅂㅅ',
  'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
const TENSE: Record<string, string> = {ㄱ: 'ㄲ', ㄷ: 'ㄸ', ㅂ: 'ㅃ', ㅅ: 'ㅆ', ㅈ: 'ㅉ'};
const ASPIRATE: Record<string, string> = {ㄱ: 'ㅋ', ㄲ: 'ㅋ', ㅋ: 'ㅋ', ㄷ: 'ㅌ', ㅅ: 'ㅌ', ㅆ: 'ㅌ', ㅌ: 'ㅌ', ㅈ: 'ㅊ', ㅊ: 'ㅊ', ㅂ: 'ㅍ', ㅍ: 'ㅍ'};
const REP: Record<string, string> = {ㄲ: 'ㄱ', ㅋ: 'ㄱ', ㅅ: 'ㄷ', ㅆ: 'ㄷ', ㅈ: 'ㄷ', ㅊ: 'ㄷ', ㅌ: 'ㄷ', ㅎ: 'ㄷ', ㅍ: 'ㅂ'};
const rep = (f: string) => REP[f] ?? f; // the 7 finals

type Syl = {on: string; v: string; co: string[]};

export const isHangul = (ch: string) => ch >= '가' && ch <= '힣';

function split(word: string): Syl[] {
  return [...word].map(ch => {
    const n = ch.charCodeAt(0) - 0xac00;
    return {on: ONSETS[Math.floor(n / 588)]!, v: VOWELS[Math.floor(n / 28) % 21]!, co: [...CODAS[n % 28]!]};
  });
}

// One final (or a double final kept as two letters) meeting the next onset; changes both in place.
function join(a: Syl, b: Syl) {
  const c = a.co;
  if (!c.length) return;
  if (b.on === 'ㅇ') { // linking: the (second) final moves over; ㅎ goes silent
    if (c[c.length - 1] === 'ㅎ') c.pop();
    if (!c.length || c[0] === 'ㅇ' && c.length === 1) return;
    let m = c.pop()!;
    if (c.length && m === 'ㅅ' && 'ㄱㅂ'.includes(c[0]!)) m = 'ㅆ'; // 없어 [업써]
    if (b.v === 'ㅣ') m = m === 'ㄷ' ? 'ㅈ' : m === 'ㅌ' ? 'ㅊ' : m; // 굳이 [구지], 같이 [가치]
    b.on = m;
    return;
  }
  const last = c[c.length - 1]!;
  if (last === 'ㅎ') { // 좋다 [조타], 좋습니다 [조씀니다], 놓는 [논는], 않는 [안는]
    c.pop();
    if ('ㄱㄷㅈ'.includes(b.on)) b.on = ASPIRATE[b.on]!;
    else if (b.on === 'ㅅ') b.on = 'ㅆ';
    else if (!c.length) c.push(b.on === 'ㄴ' ? 'ㄴ' : 'ㄷ');
  } else if (b.on === 'ㅎ' && ASPIRATE[last]) { // 축하 [추카], 입학 [이팍], 못하다 [모타다]
    b.on = ASPIRATE[last]!;
    c.pop();
  }
  if (!c.length) return;
  const double = c.length === 2;
  // 값 [갑]; 넓다 [널따]; 젊다 [점따]; 읽다 [익따] but 읽고 [일꼬]
  const [c0, c1] = c as [string, string?];
  const f = rep(!c1 ? c0 : c0 !== 'ㄹ' ? c0 : c1 === 'ㄱ' ? (b.on === 'ㄱ' ? 'ㄹ' : 'ㄱ') : 'ㅁㅍ'.includes(c1) ? c1 : 'ㄹ');
  c.splice(0, 2, f);
  if ((('ㄱㄷㅂ'.includes(f)) || double) && TENSE[b.on]) b.on = TENSE[b.on]!; // 학교 [학꾜], 앉다 [안따]
  if (b.on === 'ㄹ') { // 국립 [궁닙], 심리 [심니], 신라 [실라]
    if (f === 'ㄴ') c[0] = 'ㄹ';
    else if (f !== 'ㄹ') b.on = 'ㄴ';
  } else if (f === 'ㄹ' && b.on === 'ㄴ') b.on = 'ㄹ'; // 설날 [설랄]
  if ('ㄴㅁ'.includes(b.on)) c[0] = ({ㄱ: 'ㅇ', ㄷ: 'ㄴ', ㅂ: 'ㅁ'} as Record<string, string>)[c[0]!] ?? c[0]!; // 합니다 [함니다]
}

// [a, i, u, e, o] per onset; voiced: the plain stops inside a word
const ROWS: Record<string, string[]> = {
  k: ['カ', 'キ', 'ク', 'ケ', 'コ'], g: ['ガ', 'ギ', 'グ', 'ゲ', 'ゴ'], t: ['タ', 'ティ', 'トゥ', 'テ', 'ト'], d: ['ダ', 'ディ', 'ドゥ', 'デ', 'ド'],
  p: ['パ', 'ピ', 'プ', 'ペ', 'ポ'], b: ['バ', 'ビ', 'ブ', 'ベ', 'ボ'], c: ['チャ', 'チ', 'チュ', 'チェ', 'チョ'], j: ['ジャ', 'ジ', 'ジュ', 'ジェ', 'ジョ'],
  s: ['サ', 'シ', 'ス', 'セ', 'ソ'], n: ['ナ', 'ニ', 'ヌ', 'ネ', 'ノ'], r: ['ラ', 'リ', 'ル', 'レ', 'ロ'], m: ['マ', 'ミ', 'ム', 'メ', 'モ'],
  h: ['ハ', 'ヒ', 'フ', 'ヘ', 'ホ'], '': ['ア', 'イ', 'ウ', 'エ', 'オ'],
};
const ROW: Record<string, string> = {ㄱ: 'k', ㄲ: 'k', ㅋ: 'k', ㄷ: 't', ㄸ: 't', ㅌ: 't', ㅂ: 'p', ㅃ: 'p', ㅍ: 'p', ㅈ: 'c', ㅉ: 'c', ㅊ: 'c',
  ㅅ: 's', ㅆ: 's', ㄴ: 'n', ㄹ: 'r', ㅁ: 'm', ㅎ: 'h', ㅇ: ''};
const VOICED: Record<string, string> = {k: 'g', t: 'd', p: 'b', c: 'j'};
const SMALL: Record<string, string> = {ア: 'ァ', イ: 'ィ', ウ: 'ゥ', エ: 'ェ', オ: 'ォ', ヤ: 'ャ', ユ: 'ュ', ヨ: 'ョ'};

function moraOf(row: string, v: string, first: boolean): string {
  const [a, i, u, e, o] = ROWS[row] as [string, string, string, string, string];
  const plain = 'ㅏ'.includes(v) ? a : 'ㅣ'.includes(v) ? i : 'ㅜㅡ'.includes(v) ? u : 'ㅐㅔ'.includes(v) ? e : 'ㅓㅗ'.includes(v) ? o : null;
  if (plain) return plain;
  if (v === 'ㅢ') return row || !first ? i : 'ウィ'; // 희 [히], 주의 [주이], 의사 [ウィ]
  if ('ㅒㅖ'.includes(v)) return row ? e : 'イェ'; // 계 [게]
  const y = 'ㅑ'.includes(v) ? 'ヤ' : 'ㅠ'.includes(v) ? 'ユ' : 'ㅕㅛ'.includes(v) ? 'ヨ' : null;
  if (y) return !row ? y : row === 'c' || row === 'j' ? [a, u, o][['ヤ', 'ユ', 'ヨ'].indexOf(y)]! : (row === 't' || row === 'd' ? e : i) + SMALL[y]!;
  const w = v === 'ㅘ' ? 'ア' : v === 'ㅝ' ? 'オ' : v === 'ㅟ' ? 'イ' : 'エ'; // ㅙㅚㅞ: we
  if (!row) return w === 'ア' ? 'ワ' : 'ウ' + SMALL[w]!;
  if (row === 'h' && w === 'ア') return 'ファ';
  return (row === 't' || row === 'd' ? o : u) + SMALL[w]!; // 과 クァ, 돼 トェ, 뭐 ムォ
}

// One word (Hangul only) to kana, one entry per syllable. small: finals as ㇰㇷ゚ㇽㇺ instead of クプルム.
export function koKana(word: string, small = false): KoSyllable[] {
  const s = split(word);
  for (let i = 0; i + 1 < s.length; i++) join(s[i]!, s[i + 1]!);
  const [c0, c1] = s[s.length - 1]!.co as [string?, string?];
  if (c0) s[s.length - 1]!.co = [rep(c0 === 'ㄹ' && c1 && 'ㄱㅁㅍ'.includes(c1) ? c1 : c0)]; // a word's last final, alone
  const out: KoSyllable[] = s.map((x, i) => {
    const prev = s[i - 1];
    let row = ROW[x.on]!;
    if (prev && 'ㄱㄷㅂㅈ'.includes(x.on) && (!prev.co.length || 'ㄴㄹㅁㅇ'.includes(prev.co[0]!))) row = VOICED[row]!;
    return {kana: moraOf(row, x.v, i === 0), cls: 'ㄲㄸㅃㅆㅉ'.includes(x.on) ? 'kt' : 'ㅋㅌㅍㅊ'.includes(x.on) ? 'ka' : ''};
  });
  s.forEach((x, i) => {
    const next = s[i + 1]?.on;
    const f = x.co[0];
    if (!f) { // a tense or aspirated onset after a vowel is held: アッカ, アッタ (ㅋ is not: アカ)
      if (next && 'ㄲㄸㅃㅆㅉㅌㅍㅊ'.includes(next)) out[i]!.kana += 'ッ';
      return;
    }
    out[i]!.kana += f === 'ㄴ' || f === 'ㅇ' ? 'ン'
      : f === 'ㄷ' ? 'ッ'
        : f === 'ㄹ' ? (small ? 'ㇽ' : 'ル')
          : f === 'ㅁ' ? (next && 'ㅁㅂㅃㅍ'.includes(next) ? 'ン' : small ? 'ㇺ' : 'ム')
            : f === 'ㄱ' ? (next && !'ㅅㅆ'.includes(next) ? 'ッ' : small ? 'ㇰ' : 'ク')
              : (next && 'ㅂㅃㅍ'.includes(next) ? 'ッ' : small ? 'ㇷ゚' : 'プ'); // ㅂ
  });
  return out;
}
