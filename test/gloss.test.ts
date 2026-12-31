// English meanings under hard words: the lemmas a word may be, the level filter, the pack's rows, and on screen with and without kana.
import {test, vi} from 'vitest';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {parseHTML} from 'linkedom';
import {parseCmudict} from 'en-kana';
import * as Kana from '../lib/kana';
import {enLemmas, glossOf, parseGloss} from '../lib/gloss';

const enGloss = (w: string, d: ReturnType<typeof parseGloss>, upTo: number) => glossOf(w, d, upTo, enLemmas);
import {PACKS} from '../lib/packs/catalog';
import {fileKey, toB64} from '../lib/packs/store';
import {cueLines, kanaLines} from '../lib/render';
import {DEFAULTS, type Settings} from '../lib/settings';
import {parseVtt} from '../lib/vtt';

Object.assign(globalThis, {document: parseHTML('<html><body></body></html>').document});
const P = PACKS['gloss-en-ja']!;
const text = gunzipSync(readFileSync(P.dir + P.files[0]!.name)).toString();

test('lemmas: the word, then its -s -ed -ing -er -est and -\'s forms', () => {
  for (const [w, l] of [['Tragedies', 'tragedy'], ['muttered', 'mutter'], ['stopped', 'stop'], ['saluting', 'salute'], ['inmate\'s', 'inmate'],
    ['wept', 'wept'], ['vilest', 'vile'], ['bossier', 'bossy'], ['grudges', 'grudge']] as const)
    assert.ok(enLemmas(w).includes(l), `${w} -> ${l}: ${enLemmas(w)}`);
  assert.equal(enLemmas('dump')[0], 'dump');
  assert.ok(!enLemmas('boss').includes('bos'), 'ss is not a plural');
});

test('the pack: every row a lemma, a CEFR-J level and senses', () => {
  const d = parseGloss(text);
  assert.equal(d.size, text.trim().split('\n').length);
  for (const [w, e] of d) {
    assert.match(w, /^[a-z][a-z' -]*$/);
    assert.ok(e.level >= 0 && e.level <= 6 && e.senses.length && e.senses.every(s => /^[nvaibpcx]$/.test(s.pos) && s.gloss), w);
  }
  assert.equal(d.get('tragedy')?.level, 3); // B1
  assert.equal(d.get('subpoena')?.level, 0); // not in the lists: rare
});

test('only words harder than what the viewer knows; the note in brackets left for later', () => {
  const d = parseGloss('tragedy\t3\tn:悲劇\ndump\t3\tv:捨てる;v:振る(恋人を)\nsubpoena\t0\tn:召喚状\nsteed\t6\tn:馬(乗用の)\n');
  assert.equal(enGloss('tragedies', d, 2), '悲劇');
  assert.equal(enGloss('tragedy', d, 3), null);
  assert.equal(enGloss('Subpoena', d, 4), '召喚状');
  assert.equal(enGloss('steed', d, 4), '馬');
  assert.equal(enGloss('dumped', d, 2), '捨てる');
  assert.equal(enGloss('zork', d, 0), null);
});

let stored: Record<string, unknown> = {};
vi.stubGlobal('chrome', {storage: {local: {get: async (ks: string[]) => Object.fromEntries(ks.filter(k => k in stored).map(k => [k, stored[k]]))}}});
const cue = parseVtt('WEBVTT\n\n00:00:01.000 --> 00:00:03.000\nWhat a tragedy, they muttered.\n')[0]!;
const s = (over: Partial<Settings>): Settings => ({...DEFAULTS, second: {lang: 'en', cc: false}, gloss: true, glossLevel: {en: 'b1'}, skip: 0, ...over});
// [word, meaning] of each column; the word keeps its kana ruby
const glosses = (divs: HTMLDivElement[]) => [...divs[0]!.querySelectorAll('.sw')].map(r => [r.firstChild!.firstChild!.textContent, r.lastChild!.textContent]);

test('on screen: under the word, with its kana or without; nothing without the pack or the setting', async () => {
  const dict = parseCmudict('what W AH1 T\na AH0\ntragedy T R AE1 JH AH0 D IY0\nthey DH EY1\nmuttered M AH1 T ER0 D\n');
  const withKana = (st: Settings) => kanaLines(cue, st, {dict, ranks: null});
  await Kana.ensureGloss(() => {}, 'en', [cue]);
  assert.equal(Kana.gloss, null);
  assert.deepEqual(glosses(withKana(s({}))), []);
  stored = {packs: {[P.id]: {status: 'ready', rev: P.rev}}, [fileKey(P.id, P.files[0]!.name)]: toB64(readFileSync(P.dir + P.files[0]!.name))};
  let loads = 0;
  await Kana.ensureGloss(() => loads++, 'en', [cue]); // another cue array: read again
  assert.equal(loads, 1);
  const got = Kana.gloss as {d: Map<string, unknown>} | null; // the assert above narrowed it
  assert.ok(got?.d.has('tragedy') && got.d.has('mutter') && !got.d.has('dump'), 'only the lemmas the subtitle can be');
  assert.deepEqual(glosses(withKana(s({}))), [['tragedy', '悲劇'], ['muttered', 'つぶやく']]);
  assert.ok(withKana(s({}))[0]!.querySelector('.sw > ruby > rt')!.textContent, 'the kana stays over the word');
  assert.deepEqual(glosses(withKana(s({glossLevel: {en: 'b2', ko: 'a2'}}))), [['muttered', 'つぶやく']]); // tragedy is B1
  assert.deepEqual(glosses(withKana(s({gloss: false}))), []);
  const plain = cueLines(cue, s({}), null);
  assert.deepEqual([...plain[0]!.querySelectorAll('.sw')].map(r => [r.firstChild!.textContent, r.lastChild!.textContent]), [['tragedy', '悲劇'], ['muttered', 'つぶやく']]);
  assert.equal(plain[0]!.textContent, 'What a tragedy悲劇, they mutteredつぶやく.');
});
