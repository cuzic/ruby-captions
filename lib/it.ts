// Italian to katakana by spelling rules (no dictionary): spelling -> phonemes -> syllables (shared with es.ts) -> stress -> kana.
// The way of writing it is in research_notes/kana-it.md. Stress is not written as ー: the stressed syllable gets level 2 (a color).
import {syllables} from './es.ts';

export type ItSyllable = {kana: string; level: 1 | 2; cls: ''; ipa: string};
type Syl = ReturnType<typeof syllables>[number];

// function words said weak in a sentence (level 1 throughout)
export const WEAK = new Set(('il lo la i gli le un uno una di a da in con su per tra fra e ed o ma che se non mi ti si ci vi ne li '
  + 'del dello della dei degli delle al allo alla ai agli alle nel nello nella nei negli nelle sul sullo sulla sui sugli sulle col').split(' '));

// Words held with the spelling fixed (the accent written in): stress on the 3rd/4th syllable from the end, hiatus (zio, mio), ...
const STRESS: Record<string, string> = Object.fromEntries(('màcchina telèfono sùbito mùsica èssere prèndere crèdere mèttere scrìvere vìvere chiùdere pèrdere chièdere decìdere '
  + 'ricèvere accèndere spèndere rispòndere divìdere còrrere lèggere scègliere protèggere risòlvere succèdere scèndere rèndere tòglière còglière riprèndere prèmere '
  + 'spègnere riflèttere cèdere accèdere esplòdere rimuòvere compètere attèndere comprèndere ripètere procèdere difèndere coinvòlgere richièdere '
  + 'dìcono vògliono pòssono dèvono vèdono vèngono fàcile difficile possìbile utile inùtile mòbile immòbile nòbile fràgile dòcile àgile fèrtile stèrile sìmile ùmile '
  + 'nùmero càmera mèdico anima àlbero ùltimo pròssimo ùnico sèmplice tàvolo òrdine orìgine giòvane perìodo pàgina zùcchero àbito lìmite tìtolo cìnema '
  + 'òttimo pèssimo sèttimo dècimo pròssima pròssimi pròssime ùltima ùltimi ùltime stòmaco època aèreo eràvate màssimo mìnimo uòmini uòmo òpera lèttera pòvero còdice sècolo gènere sòlito còmpito pròposito esèrcito tèrmine règola òspite prèstito '
  + 'dèbito còmodo pòpolo mèrito pèrdita èstero cròpola mòdulo mònaco fòrmula fenòmeno òbbligo òrbita satèllite sàbato domènica '
  + 'càmbiano stùdiano àbbiano sàppiano òdiano inìziano ìndicano signìficano dìcano dimènticano '
  + 'fècero vènnero dìssero sciòpero lìbero tènero mìsero gènero còllera màschera svìzzera tèssera suòcera ùtero elicòttero frigorìfero telecàmera videocàmera fotocàmera diàlogo '
  + 'zìo zìa zìi zìe mìo mìa mìe tùo tùa sùo sùa ìo vìa vìe dìo addìo marìa').split(' ').map(x => [x.normalize('NFD').replace(/[\u0300-\u036f]/g, ''), x]));
// the ending of a word stressed on the third syllable from the end, unless an exception (-ano -ono: parlano, tengono; -ico -ica: tecnica, logica)
const ANTE: [RegExp, RegExp | null][] = [
  [/(ano|ono)$/, /^(italiano|americano|africano|umano|romano|lontano|sovrano|capitano|cittadino|vaticano|siciliano|ucraino|milano|bolzano|gaetano|[a-z]*(?<![cg]|gl)iano|[a-z]*icano)$/],
  [/(ic[oa]|ic[hi]e?)$/, /^(amic|nemic|antic|fatic|formic|pudic|mendic|ortic|bicicl)/],
  [/(ebbero|ssero)$/, null],
  [/olog[oa]$/, null],
  [/bil[ei]$/, null],
  [/vamo$/, null],
  [/^ecco(lo|la|li|le|mi|ti|ci|vi|ne)$/, null],
];
// -ia -ie said with the stress on the i (farmacia, osteria, filosofia): written with the accent
const HIATUS_WORDS = new Set(('farmacia osteria trattoria pizzeria birreria libreria pasticceria filosofia geografia fotografia biografia energia allergia bugia '
  + 'follia poesia ironia malattia pazzia cortesia economia anatomia democrazia teoria batteria magia polizia bugie strategia emorragia nostalgia chirurgia ').split(' ').map(x => x.trim()).filter(Boolean));

// z said as dz (default: ts)
const DZ = /^(ze|zo|zan?zar|zai|zeb|zaff|mezz[aeio]|mezzo|azzurr|romanz|pranz|magazzin|orizzont|bronz|benzin|ozon|bizzarr|\w*izz(?:are|ato|ata|ati|ate|azione))/;

const ACCENT: Record<string, string> = {à: 'a', è: 'e', é: 'e', ì: 'i', í: 'i', ò: 'o', ó: 'o', ù: 'u', ú: 'u'};
const VOW = 'aeiouàèéìíòóùú';
const FRONT = 'eiéèìí';

// ---- spelling -> phonemes (a ˈ before an accented vowel; i and u stay plain, syllables() makes glides of them). dz, ts, tʃ, dʒ, ʃ, ʎ, ɲ are one phoneme each.
export function itPhones(word: string, voiced = false): string[] | null {
  const w = word.toLowerCase().replace(/['’]/g, ''), ph: string[] = [];
  const isV = (c: string | undefined) => !!c && VOW.includes(c);
  const front = (c: string | undefined) => !!c && FRONT.includes(c);
  const long = (i: number) => i > 0 && isV(w[i - 1]); // ʃ ʎ ts dz after a vowel inside a word are said long
  // the i of ci gi sci gli before another vowel is not said
  const quiet = (j: number) => w[j] === 'i' && isV(w[j + 1]) ? 1 : 0;
  for (let i = 0; i < w.length; i++) {
    const c = w[i]!, nx = w[i + 1];
    if ('aeiou'.includes(c)) ph.push(c);
    else if (ACCENT[c]) ph.push('ˈ' + ACCENT[c]);
    else if ('bdflmnpt'.includes(c)) ph.push(c);
    else if (c === 'v') ph.push('v');
    else if (c === 'r') ph.push('ɾ');
    else if (c === 'h') continue;
    else if (c === 'k') ph.push('k');
    else if (c === 'x') ph.push('k', 's');
    else if (c === 'y') ph.push('i');
    else if (c === 'q') ph.push('k');
    else if (c === 'c' || c === 'g') {
      const dbl = nx === c, a = dbl ? w[i + 2] : nx, n = dbl ? 2 : 1;
      if (c === 'g' && !dbl && a === 'n') { ph.push('ɲ'); i++; }
      else if (c === 'g' && !dbl && a === 'l' && w[i + 2] === 'i') { for (let k = long(i) ? 2 : 1; k > 0; k--) ph.push('ʎ'); i++; i += quiet(i + 1); }
      else if (c === 'c' && a === 'q') ph.push('k'); // acqua: k k w
      else if (front(a)) { const p = c === 'c' ? 'tʃ' : 'dʒ'; for (let k = 0; k < n; k++) ph.push(p); i += n - 1 + quiet(i + n); }
      else { const p = c === 'c' ? 'k' : 'ɡ'; for (let k = 0; k < n; k++) ph.push(p); i += n - 1; if (a === 'h') i++; }
    }
    else if (c === 's') {
      if (nx === 'c' && front(w[i + 2])) { ph.push('ʃ'); if (long(i)) ph.push('ʃ'); i += 1 + quiet(i + 2); }
      else if (nx === 'c' && w[i + 2] === 'h') { ph.push('s', 'k'); i += 2; }
      else ph.push(nx && 'bdglmnrv'.includes(nx) ? 'z' : voiced && isV(w[i - 1]) && isV(nx) ? 'z' : 's');
    }
    else if (c === 'z') {
      const dbl = nx === 'z', dz = DZ.test(w);
      const p = dz ? 'dz' : 'ts';
      ph.push(p); if (dbl || long(i)) ph.push(p);
      if (dbl) i++;
    }
    else return null; // a letter Italian does not have (w, j, ç, ä ...): no kana
  }
  return ph.some(p => /[aeiou]/.test(p)) ? ph : null;
}

// ---- phonemes -> kana. Rows: a i u e o
const R = (s: string) => s.split(' ');
const ROW: Record<string, string[]> = {
  '': R('ア イ ウ エ オ'), p: R('パ ピ プ ペ ポ'), b: R('バ ビ ブ ベ ボ'), t: R('タ ティ トゥ テ ト'), d: R('ダ ディ ドゥ デ ド'),
  k: R('カ キ ク ケ コ'), ɡ: R('ガ ギ グ ゲ ゴ'), f: R('ファ フィ フ フェ フォ'), v: R('ヴァ ヴィ ヴ ヴェ ヴォ'), s: R('サ シ ス セ ソ'), z: R('ザ ジ ズ ゼ ゾ'),
  ʃ: R('シャ シ シュ シェ ショ'), tʃ: R('チャ チ チュ チェ チョ'), dʒ: R('ジャ ジ ジュ ジェ ジョ'), ts: R('ツァ ツィ ツ ツェ ツォ'), dz: R('ザ ジ ズ ゼ ゾ'),
  ʎ: R('リャ リ リュ リェ リョ'), ɲ: R('ニャ ニ ニュ ニェ ニョ'), m: R('マ ミ ム メ モ'), n: R('ナ ニ ヌ ネ ノ'), l: R('ラ リ ル レ ロ'), ɾ: R('ラ リ ル レ ロ'),
};
const LONE: Record<string, string> = {p: 'プ', b: 'ブ', t: 'ト', d: 'ド', k: 'ク', ɡ: 'グ', f: 'フ', v: 'ヴ', s: 'ス', z: 'ズ', ʃ: 'シュ', tʃ: 'チ', dʒ: 'ジ',
  ts: 'ツ', dz: 'ズ', ʎ: 'リ', ɲ: 'ニ', m: 'ム', n: 'ン', l: 'ル', ɾ: 'ル'};
const VI: Record<string, number> = {a: 0, i: 1, u: 2, e: 3, o: 4};

export function sylKana(x: Syl, next?: Syl): string {
  const on = x.on[x.on.length - 1] ?? '';
  const lead = x.on.slice(0, -1).map(c => LONE[c] ?? '').join('');
  const row = ROW[on] ?? ROW['']!;
  const head = x.g ? row[x.g === 'j' ? 1 : 2]! + ROW['']![VI[x.v]!] : row[VI[x.v]!]!;
  const off = x.off === 'i' ? 'イ' : x.off === 'u' ? 'ウ' : '';
  const co = x.co.map((c, i) => {
    const nx = x.co[i + 1] ?? next?.on[0];
    if (c === 'm') return nx ? 'ン' : 'ム';
    if (i === x.co.length - 1 && nx === c && next?.on[0] === c) return c === 'n' ? 'ン' : 'ッ'; // a double consonant: ッ (nn: ン)
    return LONE[c] ?? '';
  }).join('');
  return lead + head + off + co;
}

const ipaOf = (x: Syl) => x.on.join('') + x.g + x.v + x.off + x.co.join('');
export const itIpa = (ph: string[]): string => syllables(ph).map(ipaOf).join('');
export const itIpaKana = (ph: string[]): string => { const s = syllables(ph); return s.map((x, i) => sylKana(x, s[i + 1])).join(''); };

// the stress, counted from the end of the word (1: last), for a word without an accent: the next to last syllable unless the word is in STRESS or ends as ANTE says
function stressOf(word: string, n: number): number {
  const w = word.toLowerCase();
  if (n < 2) return 1;
  if (STRESS[w]) return -1; // respelled
  if (HIATUS_WORDS.has(w) || (/(?:eria|erie|fia|fie|logia|logie)$/.test(w) && w.length > 5 && !/^(materi|miseri|arteri|valeri)[ae]$/.test(w))) return -2;
  if (/[aeo]i$/.test(w)) return 1;
  if (n >= 3 && ANTE.some(([re, ex]) => re.test(w) && !(ex?.test(w)))) return 3;
  return 2;
}

export function itKana(word: string, opts: {voiced: boolean} = {voiced: true}): ItSyllable[] {
  const cut = word.split(/['’]/), tail = cut.pop()!.toLowerCase(), head = cut.join('').toLowerCase(); // l'amico: said as one word, the stress is the last part's
  let ph = itPhones(head + (STRESS[tail] ?? tail), opts.voiced);
  if (!ph) return [];
  let sy = syllables(ph);
  let st = stressOf(cut.length ? tail : word, sy.length);
  if (st === -2) { ph = itPhones(head + tail.replace(/i([ae])$/, 'ì$1'), opts.voiced)!; sy = syllables(ph); st = 0; }
  let at = sy.findIndex(x => x.acc);
  if (at < 0) at = Math.max(0, sy.length - st);
  const weak = WEAK.has(head + tail);
  return sy.map((x, i) => ({kana: sylKana(x, sy[i + 1]), level: i === at && !weak ? 2 : 1, cls: '', ipa: ipaOf(x)}));
}
