// Spanish to katakana by spelling rules (no dictionary): spelling -> phonemes (broad IPA, as Wiktionary writes it) -> syllables -> kana.
// The way of writing it is in research_notes/kana-es.md. Stress is not written as ー: the stressed syllable gets level 2 (a color).

// level 2: the stressed syllable; rr: a trilled r (color); th: the Spain-only θ of z, ce, ci (dashed underline)
export type EsSyllable = {kana: string; level: 1 | 2; cls: '' | 'rr' | 'th' | 'rr th'; ipa: string};

// function words said weak in a sentence (level 1 throughout); no (strong) and the accented forms (él, qué, sí, tú) are not here
export const WEAK = new Set(('el la los las un una unos unas de del a al en y e o u que se me te le lo les nos os con por para su sus mi mis tu tus '
  + 'sin sobre entre hasta desde hacia ante contra tras ni pero si como muy es').split(' '));

// foreign or odd words whose spelling says the wrong thing (word -> its phonemes, a ˈ before the stressed vowel)
const EXC: Record<string, string> = {pizza: 'p ˈi s a', jazz: 'ʝ ˈa s', jet: 'ʝ ˈe t'};

// ---- spelling -> phonemes. A vowel written with an accent gets a ˈ before it.
const PLAIN = 'bdfkmnpstw'; // letters that stand for the same phoneme
const ACCENT: Record<string, string> = {á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u'};
const MEX = /^(m[eé]xic|texas|texan|oaxac|xavier|ximena)/; // x said as j: México, Texas, Oaxaca, Xavier (not texto)

export function esPhones(word: string, spain: boolean): string[] | null {
  const w = word.toLowerCase(), ph: string[] = [];
  const soft = (c: string | undefined) => !!c && 'eéií'.includes(c);
  for (let i = 0; i < w.length; i++) {
    const c = w[i]!, nx = w[i + 1];
    if ('aeiou'.includes(c)) ph.push(c);
    else if (ACCENT[c]) ph.push('ˈ' + ACCENT[c]);
    else if (c === 'ü') ph.push('w');
    else if (PLAIN.includes(c)) ph.push(c);
    else if (c === 'h') { if (i === 0 && nx === 'i' && 'aeo'.includes(w[2] ?? '-')) { ph.push('ʝ'); i++; } } // hielo, hierba: initial hie- hia- hio- (not hiato)
    else if (c === 'v') ph.push('b');
    else if (c === 'ñ') ph.push('ɲ');
    else if (c === 'j') ph.push('x');
    else if (c === 'q') { ph.push('k'); if (nx === 'u') i++; }
    else if (c === 'z' || c === 'c' && soft(nx)) { if (spain || ph[ph.length - 1] !== 's') ph.push(spain ? 'θ' : 's'); } // escena: one s in Latin America
    else if (c === 'c') { if (nx === 'h') { ph.push('tʃ'); i++; } else if (nx === 'k') continue; else ph.push('k'); } // ck: rock
    else if (c === 'g') {
      if (soft(nx)) ph.push('x');
      else { ph.push('ɡ'); if (nx === 'u' && 'eéiíy'.includes(w[i + 2] ?? '-')) i++; }
    }
    else if (c === 'l') { if (nx === 'l') { ph.push('ʝ'); i++; } else ph.push('l'); }
    else if (c === 'r') {
      if (nx === 'r') { ph.push('r'); i++; } else ph.push(i === 0 || 'nls'.includes(w[i - 1]!) ? 'r' : 'ɾ');
    }
    else if (c === 'y') ph.push(nx && 'aeiouáéíóú'.includes(nx) ? 'ʝ' : 'i'); // a vowel at the end (rey, hoy)
    else if (c === 'x') { if (MEX.test(w)) ph.push('x'); else if (i === 0) ph.push('s'); else ph.push('k', 's'); }
    else return null; // a letter Spanish does not have (ç, ã ...): no kana
  }
  return ph.some(p => /[aeiou]/.test(p)) ? ph : null;
}

// ---- phonemes -> syllables
type Syl = {on: string[]; g: '' | 'j' | 'w'; v: string; off: '' | 'i' | 'u'; co: string[]; acc: boolean};
const isV = (p: string | undefined) => !!p && /^ˈ?[aeiou]$/.test(p);
const STOP = 'pbtdkɡf';

// Two consonants start a syllable together as stop/f + l/ɾ (pl, br, tr, gr ...), except dl and tl.
const cluster = (a: string, b: string) => STOP.includes(a) && (b === 'l' || b === 'ɾ') && !(b === 'l' && (a === 'd' || a === 't'));

export function syllables(ph: string[]): Syl[] {
  // j w before a consonant or the end are the vowels i u
  const p = ph.map((x, i) => (x === 'j' || x === 'w') && !isV(ph[i + 1]) ? (x === 'j' ? 'i' : 'u') : x);
  const items: ({c: string} | {n: Syl})[] = [];
  for (let i = 0; i < p.length;) {
    if (!(isV(p[i]) || (p[i] === 'j' || p[i] === 'w'))) { items.push({c: p[i]!}); i++; continue; }
    let j = i;
    while (j < p.length && (isV(p[j]) || p[j] === 'j' || p[j] === 'w')) j++;
    // the vowels in a row: a weak one (i u without an accent) next to another vowel is a glide, the rest are syllables
    let pend: '' | 'j' | 'w' = '';
    const ns: Syl[] = [];
    for (let k = i; k < j; k++) {
      const x = p[k]!, v = x.replace('ˈ', '');
      if (x === 'j' || x === 'w') { pend = x; continue; }
      const weak = (v === 'i' || v === 'u') && x === v;
      if (weak && k + 1 < j && !pend) { pend = v === 'i' ? 'j' : 'w'; continue; }
      const last = ns[ns.length - 1];
      if (weak && !pend && last && !last.off) { last.off = v as 'i' | 'u'; continue; }
      ns.push({on: [], g: pend, v, off: '', co: [], acc: x !== v});
      pend = '';
    }
    for (const n of ns) items.push({n});
    i = j;
  }
  const out: Syl[] = [];
  let cs: string[] = [];
  for (const it of items) {
    if ('c' in it) { cs.push(it.c); continue; }
    const prev = out[out.length - 1];
    let n = cs.length; // how many of the consonants since the last vowel start this syllable
    if (prev && n) n = n >= 2 && cluster(cs[n - 2]!, cs[n - 1]!) ? 2 : 1;
    if (prev) prev.co = cs.slice(0, cs.length - n);
    it.n.on = cs.slice(cs.length - n);
    out.push(it.n);
    cs = [];
  }
  if (out.length) out[out.length - 1]!.co = cs;
  return out;
}

// ---- syllables -> kana. Rows: a i u e o
const R = (s: string) => s.split(' ');
const ROW: Record<string, string[]> = {
  '': R('ア イ ウ エ オ'), p: R('パ ピ プ ペ ポ'), b: R('バ ビ ブ ベ ボ'), t: R('タ ティ トゥ テ ト'), d: R('ダ ディ ドゥ デ ド'),
  k: R('カ キ ク ケ コ'), ɡ: R('ガ ギ グ ゲ ゴ'), f: R('ファ フィ フ フェ フォ'), s: R('サ シ ス セ ソ'), θ: R('サ シ ス セ ソ'), x: R('ハ ヒ フ ヘ ホ'),
  tʃ: R('チャ チ チュ チェ チョ'), ʝ: R('ヤ イ ユ イェ ヨ'), m: R('マ ミ ム メ モ'), n: R('ナ ニ ヌ ネ ノ'), ɲ: R('ニャ ニ ニュ ニェ ニョ'),
  l: R('ラ リ ル レ ロ'), ɾ: R('ラ リ ル レ ロ'), r: R('ラ リ ル レ ロ'), w: R('ワ ウィ ウ ウェ ウォ'),
};
// a consonant with no vowel of its own: before another consonant (gracias グ) or closing a syllable (-d, -l, -s)
const LONE: Record<string, string> = {p: 'プ', b: 'ブ', t: 'ト', d: 'ド', k: 'ク', ɡ: 'グ', f: 'フ', s: 'ス', θ: 'ス', x: 'ホ', tʃ: 'チ', ʝ: 'イ', m: 'ム',
  n: 'ン', ɲ: 'ニ', l: 'ル', ɾ: 'ル', r: 'ル', w: 'ウ'};
const VI: Record<string, number> = {a: 0, i: 1, u: 2, e: 3, o: 4};

export function sylKana(x: Syl, next?: Syl): string {
  const on = x.on[x.on.length - 1] ?? '';
  const lead = x.on.slice(0, -1).map(c => LONE[c] ?? '').join('');
  const row = ROW[on] ?? ROW['']!;
  // a glide takes the row of its own vowel (ti-e: ティ + エ), then the vowel as it is
  const head = x.g ? row[x.g === 'j' ? 1 : 2]! + ROW['']![VI[x.v]!] : row[VI[x.v]!]!;
  const off = x.off === 'i' ? 'イ' : x.off === 'u' ? 'ウ' : '';
  const co = x.co.map((c, i) => c === 'm' && !(x.co[i + 1] ?? next?.on[0]) ? 'ム' : c === 'm' ? 'ン' : LONE[c] ?? '').join('');
  return lead + head + off + co;
}

const ipaOf = (x: Syl) => x.on.join('') + x.g + x.v + x.off + x.co.join('');
// The phonemes as the syllables say them (glides settled: ti-e is tje, ɡ r a s j a s), for comparing IPA from elsewhere
export const esIpa = (ph: string[]): string => syllables(ph).map(ipaOf).join('');

// Syllables of a phoneme list with no stress (for comparing with WikiPron's IPA); the word's own stress is esKana's
export const esIpaKana = (ph: string[]): string => { const s = syllables(ph); return s.map((x, i) => sylKana(x, s[i + 1])).join(''); };

export function esKana(word: string, spain = false, opts: {trill: boolean} = {trill: true}): EsSyllable[] {
  const w = word.toLowerCase();
  const ph = EXC[w] ? EXC[w]!.split(' ') : esPhones(w, spain);
  if (!ph) return [];
  const sy = syllables(ph);
  // stress: the accent, else vowel/n/s at the end: the next to last syllable; any other consonant (or y): the last
  let at = sy.findIndex(x => x.acc);
  if (at < 0) at = sy.length > 1 && /[aeiouáéíóúüns]$/.test(w) ? sy.length - 2 : sy.length - 1;
  const weak = WEAK.has(w);
  const men = /.mente$/.test(w) && sy.length > 2 ? sy.length - 2 : -1; // rápidamente: the adjective's stress and men's
  return sy.map((x, i) => {
    const all = [...x.on, x.v, ...x.co];
    const cls = [opts.trill && all.includes('r') && 'rr', all.includes('θ') && 'th'].filter(Boolean).join(' ');
    return {kana: sylKana(x, sy[i + 1]), level: (i === at || i === men) && !weak ? 2 : 1, cls: cls as EsSyllable['cls'], ipa: ipaOf(x)};
  });
}
