// The tables lib/ko-hanja/ reads (assets/ko/*.tsv.gz; their rows: lib/ko-hanja/data.ts). Run with node, which strips the types:
//   node tools/ko-hanja-dict.ts <data> <opencc> <unihan> [--hj none|ja2|ja3|ja4|ja|all]          (the report goes to stderr)
//   <data>    ~/src/ko-hanja-spike/data as its fetch.sh gets it: krdict/xml/*.xml (한국어기초사전, 2019-08-02 dump of
//             https://github.com/spellcheck-ko/korean-dict-nikl-krdict), libhangul/hanja.txt, freq/ko_full.txt and freq/ja_full.txt (FrequencyWords)
//   <opencc>  JPShinjitaiCharacters.txt, TSCharacters.txt, TWVariants.txt of https://github.com/BYVoid/OpenCC data/dictionary/ (commit 27a96158)
//   <unihan>  Unihan_Variants.txt and Unihan_OtherMappings.txt (Unicode 18.0.0)
//   --hj      which of the words only hanja.txt has (used only when the Japanese subtitle shows them): none; ja = those whose every hanja is
//             one a Japanese subtitle writes (in freq/ja_full.txt, in some form); ja2 / ja3 / ja4 = of those, up to 2 / 3 / 4 syllables (the default ja2); all
// The tables are what the spike (~/src/ko-hanja-spike, methods/a/build.ts, a/build-freq.ts, b/lib.ts, b/build-variants.ts) builds when it starts,
// less what the first release does not use (context words, Japanese word counts). Each file is read back and must give the same tables.
import {readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {gunzipText, parseKoHanja, type KoHanjaData, type KrHan} from '../lib/ko-hanja/data.ts';
import {addVerb, analyze, verbReads, type Ent, type VP} from '../lib/ko-hanja/a.ts';
import {stemForms} from '../lib/ko-hanja/b.ts';

const args = process.argv.slice(2), opt = (f: string) => args.includes(f) ? args[args.indexOf(f) + 1] : undefined;
const [dataDir, openccDir, unihanDir] = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--hj');
const HJ = opt('--hj') ?? 'ja2';
if (!unihanDir || !/^(none|ja[234]?|all)$/.test(HJ)) throw new Error('usage: node tools/ko-hanja-dict.ts <data> <opencc> <unihan> [--hj none|ja2|ja3|ja4|ja|all]');
const rd = (p: string) => readFileSync(p, 'utf8');
const log = (...a: unknown[]) => console.error(...a);

// ---- krdict XML: one record per entry, for A (file order as listed) and for B (files in number order, as krdict.tsv) ----
const un = (s: string) => s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
interface Kr {w: string; pos: string; o: string; level: string; forms: string[]; person: boolean; title: boolean; ja: string; hom: string}
const xmlDir = `${dataDir}/krdict/xml/`, files = readdirSync(xmlDir).filter(f => f.endsWith('.xml'));
const byFile = new Map<string, Kr[]>();
for (const f of files) byFile.set(f, rd(xmlDir + f).split('<LexicalEntry ').slice(1).map(e => {
  const head = e.split('<Sense ')[0]!;
  const feat = (s: string, a: string) => un(s.match(new RegExp(`<feat att="${a}" val="([^"]*)"`))?.[1] ?? '');
  return {
    w: feat(head.split('<Lemma>')[1] ?? '', 'writtenForm'), pos: feat(head, 'partOfSpeech'), o: feat(head, 'origin'), level: feat(head, 'vocabularyLevel'), hom: feat(head, 'homonym_number'),
    forms: [...head.matchAll(/val="활용" \/>\s*<feat att="writtenForm" val="([^"]*)"/g)].map(m => un(m[1]!)),
    person: /att="definition" val="[^"]*\(\d{3,4}~\d{3,4}\)/.test(e), // a person (이순신): years of birth and death
    title: /semanticCategory" val="[^"]*(직위|직업|종교인)/.test(head) || /<feat att="definition" val="[^"]*(직위|책임자|성직자|직업)/.test(e.split('<Equivalent>')[0]!), // a post (과장 課長)
    ja: e.split('<Sense ').slice(1).map(s => { const q = s.split('<Equivalent>').find(x => x.includes('val="일본어"')); return q ? feat(q, 'lemma') : ''; }).join(' | '),
  };
}));
// B reads the entries as krdict.tsv rows split at tabs: a Japanese equivalent with a tab in it (5,144 rows) loses what follows (shortcut: kept so the
// output is the spike's; taking every sense's glosses needs the scores measured again)
const asRow = (e: Kr): Kr => { const [w = '', hom = '', pos = '', o = '', level = '', ja = ''] = [e.w, e.hom, e.pos, e.o, e.level, e.ja].join('\t').split('\t'); return {...e, w, hom, pos, o, level, ja}; };
const krA = files.flatMap(f => byFile.get(f)!), krB = [...files].sort((a, b) => parseInt(a) - parseInt(b)).flatMap(f => byFile.get(f)!.map(asRow));
log('krdict', krA.length, 'entries');

// ---- hanja.txt ----
const hanjaTxt = rd(`${dataDir}/libhangul/hanja.txt`).split('\n').filter(l => l && l[0] !== '#').map(l => l.split(':') as [string, string, string?]);
const reading = new Map<string, Set<string>>(); // a hanja's readings (사이시옷's 찻 깃 are none, so 찻잔 is not 茶盞)
for (const [h, c] of hanjaTxt) if (h && c && [...h].length === 1 && [...c].length === 1) (reading.get(c) ?? reading.set(c, new Set()).get(c)!).add(h);

// ---- A (methods/a/build.ts): H hanja words, N native headwords, B native bound nouns, V native verbs ----
const RANK: Record<string, number> = {초급: 0, 중급: 1, 고급: 2};
const isHanA = (s: string) => /^[\u3400-\u9fff\uf900-\ufaff]+$/.test(s), isHangulA = (s: string) => /^[가-힣]+$/.test(s);
const initVariants = (syl: string) => { // 두음법칙: ㄹ→ㄴ/ㅇ, ㄴ→ㅇ, and back
  const c = syl.charCodeAt(0) - 0xac00, cho = Math.floor(c / 588), rest = c % 588, out = [syl], mk = (ch: number) => String.fromCharCode(0xac00 + ch * 588 + rest);
  if (cho === 5) out.push(mk(2), mk(11)); if (cho === 2) out.push(mk(11), mk(5)); if (cho === 11) out.push(mk(2), mk(5));
  return out;
};
const readsAs = (han: string, hg: string) => [...han].every((c, i) => { const r = reading.get(c); return !r || initVariants(hg[i]!).some(v => r.has(v)); });
const NOUN = new Set(['명사', '의존 명사', '대명사', '수사']), ADV = new Set(['부사', '감탄사', '관형사']), VERB = new Set(['동사', '형용사', '보조 동사', '보조 형용사']);
const LIGHT = new Set(['나다', '내다', '짓다', '치다', '부리다', '나가다']); // one hanja + these is hanja too (火내다)
const DERIV: Record<string, string> = {하다: 'h', 되다: 'd', 스럽다: 's', 롭다: 'r', 히: 'i', 시키다: 't', 드리다: 'g', 당하다: 'h', 받다: 'h'};
const H = new Map<string, Ent[]>(), N = new Map<string, number>(), Bn = new Set<string>(), V: [number, string, string[]][] = [];
const addH = (k: string, out: string, lv: number, fl: string) => {
  const l = H.get(k) ?? H.set(k, []).get(k)!, hit = l.find(x => x[0] === out);
  if (hit) { hit[1] = Math.min(hit[1], lv); if (!hit[2].includes(fl)) hit[2] += fl; } else l.push([out, lv, fl]);
};
const addN = (k: string, lv: number) => N.set(k, Math.min(N.get(k) ?? 9, lv));
function align(w: string, o: string): {seg: string; han: boolean}[] | null { // the origin laid on the spelling; null when they do not match
  const segs: {seg: string; han: boolean}[] = [];
  let i = 0;
  for (const p of o.replace(/[▽▼]/g, '').split(' ').filter(Boolean).map(p => p.split('/')[0]!)) {
    if (isHanA(p)) { const n = [...p].length, hg = w.slice(i, i + n); if (hg.length < n || !isHangulA(hg) || !readsAs(p, hg)) return null; segs.push({seg: p, han: true}); i += n; }
    else if (isHangulA(p)) { if (w.slice(i, i + p.length) !== p) return null; segs.push({seg: p, han: false}); i += p.length; }
    else return null;
  }
  return i === w.length ? segs : null;
}
for (const e of krA) {
  const w = e.w.replace(/-/g, ''), lv = RANK[e.level] ?? 3;
  if (!w || !isHangulA(w) || e.pos === '접사' || e.pos === '어미' || e.pos === '조사') continue;
  const segs = e.o ? align(w, e.o) : null;
  if (VERB.has(e.pos)) {
    if (segs && segs.length === 2 && segs[0]!.han && !segs[1]!.han && DERIV[segs[1]!.seg]) {
      const stem = w.slice(0, segs[0]!.seg.length);
      addH(stem, segs[0]!.seg, lv, DERIV[segs[1]!.seg]!);
      if (stem.length === 1 && w.endsWith('다')) V.push([lv, w.slice(0, -1), e.forms]); // 위하다 also keeps 위해 from 危害
      continue;
    }
    if (segs && segs.length === 2 && segs[0]!.han && !segs[1]!.han && segs[1]!.seg.endsWith('다') && (segs[0]!.seg.length >= 2 || LIGHT.has(segs[1]!.seg))) {
      addH(w.slice(0, segs[0]!.seg.length), segs[0]!.seg, lv, 'v'); continue; // 도망가다 逃亡 가다
    }
    if (w.endsWith('다')) V.push([lv, w.slice(0, -1), e.forms]);
    continue;
  }
  if (!NOUN.has(e.pos) && !ADV.has(e.pos)) continue;
  const fl = NOUN.has(e.pos) ? (e.pos === '의존 명사' ? 'nb' : 'n') : 'a';
  if (e.person) { addN(w, lv); continue; }
  if (segs && segs.length === 2 && segs[0]!.han && !segs[1]!.han && segs[1]!.seg === '히') { addH(w.slice(0, -1), segs[0]!.seg, lv, 'i'); continue; }
  if ((!segs || !segs.some(s => s.han)) && e.pos === '의존 명사') Bn.add(w);
  if (!segs || !segs.some(s => s.han)) { addN(w, e.pos === '의존 명사' || e.pos === '대명사' ? 0 : lv); continue; }
  if (segs.length === 1) { addH(w, segs[0]!.seg, lv, e.title ? fl + 'p' : fl); continue; }
  if (segs.every(s => !s.han || s.seg.length >= 2)) addH(w, segs.map(s => s.seg).join(''), lv, fl);
  else addN(w, lv);
}

// ---- B (methods/b/lib.ts): candidates and their krdict level, headword shapes, glosses, native readings ----
const isHan = (c: string) => /\p{Script=Han}/u.test(c), isHangul = (c: string) => c >= '가' && c <= '힣';
const LV: Record<string, number> = {초급: 3, 중급: 2, 고급: 1, 없음: 0, '': 0};
const inHanjaTxt = new Set(hanjaTxt.map(([h, c]) => h + ':' + c));
const kr = new Map<string, Kr[]>();
for (const e of krB) if (e.w && !e.w.includes('-')) (kr.get(e.w) ?? kr.set(e.w, []).get(e.w)!).push(e);
const cand = new Map<string, string[]>(), level = new Map<string, string>(), altOf = new Set<string>(), verbal = new Set<string>();
const gloss = new Map<string, Set<string>>(), krNative = new Set<string>(), krHan = new Map<string, KrHan>();
const addCand = (h: string, c: string) => {
  const hs = [...h], cs = [...c];
  if (hs.length !== cs.length || !cs.every(isHan) || !cs.every((x, i) => reading.get(x)?.has(hs[i]!))) return false;
  const a = cand.get(h) ?? cand.set(h, []).get(h)!; if (!a.includes(c)) a.push(c);
  return true;
};
const GRAM = /^(하다|되다|히|시키다|스럽다|롭다|스레|나다|내다|없다|없이|이|로|껏|꾼|님|들|적|당하다|받다|드리다|하|되)$/;
for (const es of kr.values()) for (const e of es) {
  const info = krHan.get(e.w) ?? krHan.set(e.w, {hanLen: 0, full: false, gramRest: false, mixed: false}).get(e.w)!;
  if (!e.o) { krNative.add(e.w); continue; }
  const alts = e.o.split('/'); // 陞進/昇進 are one word: the one hanja.txt has stands for it
  const canon = alts.find(o => inHanjaTxt.has([...e.w].slice(0, [...o.split(' ')[0]!].length).join('') + ':' + o.split(' ')[0])) ?? alts[0];
  for (const o of alts) {
    const parts = o.split(' ');
    let han = '', i = 0;
    for (; i < parts.length && [...parts[i]!].every(isHan); i++) han += parts[i];
    if (!han) continue;
    const n = [...han].length, hh = [...e.w].slice(0, n).join('');
    if (![...hh].every(isHangul)) continue;
    const rest = parts.slice(i).join('');
    if (rest && !e.w.startsWith(hh + rest.slice(0, 1))) continue;
    if (n > info.hanLen) info.hanLen = n;
    if (!rest && n === [...e.w].length) info.full = true;
    if (rest && GRAM.test(rest)) info.gramRest = true;
    if (/^(하다|되다|시키다|하|되)$/.test(rest)) verbal.add(hh + ':' + han);
    if (rest && !GRAM.test(rest) && ![...rest].every(isHan)) info.mixed = true;
    addCand(hh, han);
    if (o !== canon) altOf.add(hh + ':' + han);
    if (!level.has(hh + ':' + han) || e.level !== '없음') level.set(hh + ':' + han, e.level);
    if (rest && !GRAM.test(rest)) continue; // glosses only of the word itself (and with 하다 ...)
    const g = gloss.get(han) ?? gloss.set(han, new Set()).get(han)!;
    for (const m of e.ja.matchAll(/([ぁ-んァ-ヶー]*)【([^】]*)】|([ァ-ヶー]{3,})/g)) {
      if (m[3]) { g.add(m[3]); continue; }
      const k = m[2]!.match(/^[\p{Script=Han}々]+/u)?.[0];
      if (k && (k.length >= 2 || ['초급', '중급'].includes(e.level))) g.add(k); // a one-hanja gloss (時, 目) only for an easy word
      if (m[1] && m[1].length >= 3) g.add(m[1]);
    }
  }
}
assert.ok([...level.values()].every(l => l in LV), 'a krdict level not known');
const krCand = new Map([...cand].map(([k, cs]) => [k, [...cs]]));
// native readings: krdict's endings and particles, native verb stem forms, native nouns
const ends = new Set<string>();
for (const e of krB) { const h = e.w.replace(/^-|-$/g, ''); if (h && (e.pos === '어미' || e.pos === '조사') && [...h].every(isHangul)) ends.add(h); }
const vstem = new Set<string>(), nounN = new Set<string>(), nativeVerb = new Set<string>(); // nativeVerb: headwords whose stem forms are vstem
for (const es of kr.values()) for (const e of es) {
  if (/동사|형용사/.test(e.pos) && e.w.endsWith('다') && e.w.length > 1) { if (!e.o) { nativeVerb.add(e.w); for (const [f, merged] of stemForms(e.w.slice(0, -1))) vstem.add(f + (merged ? '*' : '')); } }
  else if (!e.o && /명사|대명사|부사|감탄사|수사|관형사/.test(e.pos)) nounN.add(e.w);
}

// ---- hanja forms: what a Japanese subtitle may write (b/build-variants.ts), and the form to show ----
function charSet(c: string) { return c + (variants.get(c.normalize('NFKC')) ?? ''); }
const cp = (u: string) => String.fromCodePoint(parseInt(u.slice(2), 16));
const vmap = new Map<string, Set<string>>(), addV = (a: string, b: string) => { if (a !== b) (vmap.get(a) ?? vmap.set(a, new Set()).get(a)!).add(b); };
const tsv = (p: string) => rd(p).split('\n').filter(l => l && l[0] !== '#').map(l => l.split('\t') as [string, string]);
const jpRev = new Map<string, string>();
for (const [shin, olds] of tsv(`${openccDir}/JPShinjitaiCharacters.txt`)) for (const o of olds.split(' ')) { addV(o, shin); addV(shin, o); if (o !== shin && !jpRev.has(o)) jpRev.set(o, shin); }
const uniVar = new Map<string, Map<string, string[]>>(); // char -> field -> chars
for (const l of rd(`${unihanDir}/Unihan_Variants.txt`).split('\n')) {
  const m = l.match(/^(U\+\w+)\tk(\w+)Variant\t(.*)/);
  if (!m) continue;
  const to = m[3]!.split(' ').map(u => cp(u.split('<')[0]!)), f = uniVar.get(cp(m[1]!)) ?? uniVar.set(cp(m[1]!), new Map()).get(cp(m[1]!))!;
  f.set(m[2]!, to);
  if (/^(Z|Semantic|SpecializedSemantic|Simplified|Traditional)$/.test(m[2]!)) for (const t of to) addV(cp(m[1]!), t);
}
const used = new Set<string>();
for (const [, c = ''] of hanjaTxt) for (const x of c) used.add(x.normalize('NFKC'));
const variants = new Map<string, string>();
for (const c of [...used].sort()) { const s = vmap.get(c); if (s) variants.set(c, [...s].join('')); }
const mapping = (p: string) => new Map(tsv(p).map(([a, b]) => [a, b.split(' ')[0]!]));
const ts = mapping(`${openccDir}/TSCharacters.txt`), twv = mapping(`${openccDir}/TWVariants.txt`);
const jis = new Set<string>(), big5 = new Set<string>();
for (const l of rd(`${unihanDir}/Unihan_OtherMappings.txt`).split('\n')) {
  const m = l.match(/^(U\+\w+)\tk(Jis0|BigFive)\t/);
  if (m) (m[2] === 'Jis0' ? jis : big5).add(cp(m[1]!));
}
const like = (c: string) => ['Z', 'Semantic', 'SpecializedSemantic'].flatMap(f => uniVar.get(c)?.get(f) ?? []);
// shinjitai: OpenCC's table, else Unihan's Japanese new form, else the char or a variant of it in JIS X 0208 (敎 → 教)
const shinOf = (c: string) => jpRev.get(c) ?? uniVar.get(c)?.get('JapaneseNew')?.[0] ?? (jis.has(c) ? c : (v => v && (jpRev.get(v) ?? v))(like(c).find(v => jis.has(v)))) ?? c;
// Taiwan: OpenCC's t→tw, else the char or a variant of it in Big5 (Korean 敎 硏 → 教 研: the table of where Korea and Taiwan differ)
const twOf = (c: string) => twv.get(c) ?? (big5.has(c) ? c : (v => v && (twv.get(v) ?? v))(like(c).find(v => big5.has(v)))) ?? c;
const simpOf = (c: string) => ts.get(c) ?? ts.get(twOf(c)) ?? twOf(c);
const outChars = new Set<string>(used);
for (const es of H.values()) for (const [o] of es) for (const c of o) if (isHan(c)) outChars.add(c.normalize('NFKC'));
for (const cs of cand.values()) for (const h of cs) for (const c of h) outChars.add(c.normalize('NFKC'));
const krTw: string[] = [];
const charRows = [...outChars].sort().flatMap(c => {
  const [shin, simp, tw] = [shinOf(c), simpOf(c), twOf(c)];
  if (tw !== (twv.get(c) ?? c)) krTw.push(c + tw);
  const row = [c, variants.get(c) ?? '', shin === c ? '' : shin, simp === c ? '' : simp, tw === c ? '' : tw];
  return row.slice(1).some(Boolean) ? [row.join('\t')] : [];
});

// ---- the words only hanja.txt has (after krdict's, as the spike adds them) ----
const jaChars = new Set<string>();
for (const l of rd(`${dataDir}/freq/ja_full.txt`).split('\n')) for (const c of l.split(' ')[0]!) jaChars.add(c);
const hjOnly = new Map<string, string[]>();
const maxSyl = HJ === 'all' || HJ === 'ja' ? Infinity : +(HJ.slice(2) || 0);
for (const [h, c] of hanjaTxt) {
  const n = [...h].length;
  if (HJ === 'none' || n < 2 || n > maxSyl || ![...h].every(isHangul)) continue;
  if (HJ !== 'all' && ![...c].every(x => [...charSet(x)].some(v => jaChars.has(v)))) continue;
  if (krCand.get(h)?.includes(c) || hjOnly.get(h)?.includes(c) || !addCand(h, c)) continue;
  (hjOnly.get(h) ?? hjOnly.set(h, []).get(h)!).push(c);
}

// ---- the files ----
const koKey = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;
const keys = new Set<string>([...H.keys(), ...N.keys(), ...Bn, ...krHan.keys(), ...krNative, ...krCand.keys(), ...nounN, ...ends, ...nativeVerb]);
const koRows = [...keys].sort(koKey).map(k => {
  const s = krHan.get(k), fl = [['b', Bn], ['N', krNative], ['n', nounN], ['V', nativeVerb], ['e', ends]].filter(([, set]) => (set as Set<string>).has(k)).map(([f]) => f).join('');
  return [k, N.get(k) ?? '', s ? `${s.hanLen}${s.full ? 'f' : ''}${s.gramRest ? 'g' : ''}${s.mixed ? 'm' : ''}` : '', fl,
    (H.get(k) ?? []).map(e => e.join(',')).join(' '),
    (krCand.get(k) ?? []).map(c => `${c}:${LV[level.get(k + ':' + c)!]}${altOf.has(k + ':' + c) ? 'a' : ''}${verbal.has(k + ':' + c) ? 'v' : ''}`).join(' ')].join('\t');
});
assert.ok([...keys].every(k => !k.includes('\t') && !k.includes('\n') && k[0] !== '#'), 'a key with a tab, a line end or #');
const texts = {
  ko: [...koRows, '#verb', ...V.map(([lv, st, fs]) => [lv, st, ...fs].join('\t')), '#gloss', ...[...gloss].filter(([, g]) => g.size).map(([h, g]) => h + '\t' + [...g].join(' '))].join('\n') + '\n',
  hj: [...hjOnly].sort((a, b) => koKey(a[0], b[0])).map(([k, cs]) => k + '\t' + cs.join(' ')).join('\n') + '\n',
  freq: '',
  chars: charRows.join('\n') + '\n',
};

// ---- word counts (methods/a/build-freq.ts): eojeol only a noun reading or only a verb reading fits, for the stems and verbs both readings fit ----
const full = await parseKoHanja(texts);
const nf = new Map<string, number>(), vf = new Map<string, number>(), clash = new Set<string>();
for (const l of rd(`${dataDir}/freq/ko_full.txt`).split('\n')) {
  const [w, n] = l.split(' ');
  if (!w || !/^[가-힣]+$/.test(w)) continue;
  const f = +n!; if (f < 3) break;
  const cs = analyze(full, w).filter(c => c.how === 'n'), vs = verbReads(full, w);
  if (cs.length && vs.length) { clash.add('n:' + cs[0]!.stem); for (const v of vs) clash.add('v:' + v.lem); }
  else if (cs.length) nf.set(cs[0]!.stem, (nf.get(cs[0]!.stem) ?? 0) + f);
  else if (vs.length) for (const lem of new Set(vs.map(v => v.lem))) vf.set(lem, (vf.get(lem) ?? 0) + f);
}
const lg = (x = 0) => Math.round(Math.log2(1 + x) * 2) / 2;
texts.freq = [...clash].map(k => [k[0], k.slice(2), lg((k[0] === 'n' ? nf : vf).get(k.slice(2)))].join('\t')).join('\n') + '\n';

// ---- written, read back, compared ----
const out = new URL('../assets/ko/', import.meta.url).pathname;
const read: Record<string, string> = {};
for (const [name, text] of Object.entries(texts)) {
  const gz = gzipSync(text, {level: 9});
  writeFileSync(`${out}${name}.tsv.gz`, gz);
  read[name] = await gunzipText(new Uint8Array(gz));
  assert.equal(read[name], text, name);
  log(`${name}.tsv.gz`, gz.length, 'B,', text.split('\n').length - 1, 'rows');
}
const back: KoHanjaData = await parseKoHanja(read as never);
const vpre = new Map<string, VP[]>();
for (const [lv, st, fs] of V) addVerb(vpre, lv, st, fs);
const allCand = new Map(krCand);
for (const [k, cs] of hjOnly) allCand.set(k, [...(allCand.get(k) ?? []), ...cs]);
const isCand = (hc: string) => krCand.get(hc.split(':')[0]!)?.includes(hc.split(':')[1]!), only = (s: Set<string>) => new Set([...s].filter(isCand));
const lvNum = new Map([...level].filter(([k]) => isCand(k)).map(([k, l]) => [k, LV[l]!])); // the levels of candidates (krdict also has words whose reading does not match)
assert.deepEqual(back.H, H); assert.deepEqual(back.N, N); assert.deepEqual(back.B, Bn); assert.deepEqual(back.VPRE, vpre);
assert.deepEqual(back.cand, allCand); assert.deepEqual(back.level, lvNum); assert.deepEqual(back.altOf, only(altOf)); assert.deepEqual(back.verbal, only(verbal));
assert.deepEqual(back.krHan, krHan); assert.deepEqual(back.krNative, krNative); assert.deepEqual(back.nounN, nounN); assert.deepEqual(back.vstem, vstem); assert.deepEqual(back.ends, ends);
const hanKept = new Set([...allCand.values()].flat());
assert.deepEqual(back.gloss, new Map([...gloss].filter(([h, g]) => g.size && hanKept.has(h)).map(([h, g]) => [h, [...g]])));
assert.deepEqual(back.variants, variants);
assert.equal(back.Fn.size + back.Fv.size, clash.size);
log('hanja.txt words', HJ, [...hjOnly.values()].reduce((a, cs) => a + cs.length, 0), 'in', hjOnly.size, 'keys; Korean forms Taiwan writes otherwise', krTw.length, krTw.slice(0, 20).join(' '));
log('read back: the same');
