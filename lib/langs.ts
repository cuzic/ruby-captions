// One entry per kana language. To add one: an entry here + test/<code>.test.ts + an E2E case + a README section (tools/lang-check.ts checks all four); settings items of its own: settings.ts RULE_LANGS.
import * as Kana from './kana';
import {arLines, deLines, esLines, frLines, hiLines, idLines, itLines, kanaLines, koLines, ptLines, thLines, viLines, zhLines} from './render';
import type {Cue} from './vtt';
import type {Settings} from './settings';

export interface Lang {
  code: string;
  match: (subtitleLang: string) => boolean;
  ensure?: (onLoad: () => void, texts: string[]) => void; // read its data for these subtitle lines (only when that language's subtitle is shown); again when they change
  lines: (cue: Cue, s: Settings) => HTMLDivElement[] | null; // null: data not ready yet, plain lines
}

export const EN: Lang = {
  code: 'en', match: l => /^en\b/.test(l), ensure: Kana.ensureEn,
  lines: (c, s) => Kana.dict ? kanaLines(c, s, {dict: Kana.dict, ranks: Kana.ranks}) : null,
};

export const LANGS: Lang[] = [
  EN,
  {code: 'ko', match: l => /^ko\b/.test(l), ensure: Kana.ensureKo, lines: (c, s) => koLines(c, s, s.koHanja ? Kana.hanja : null)}, // hanja: content.ts drives Kana.ensureKoHanja
  {code: 'es', match: l => /^es\b/.test(l), ensure: Kana.ensureEs, lines: (c, s) => esLines(c, s, /^es-ES\b/i.test(s.second?.lang ?? ''))}, // es-ES: Spain's θ; the others: Latin America
  {code: 'fr', match: l => /^fr\b/.test(l), ensure: Kana.ensureFr, lines: (c, s) => Kana.fr ? frLines(c, s, Kana.fr) : null}, // fr-CA reads the same
  {code: 'pt', match: l => /^pt\b/.test(l), ensure: Kana.ensurePt, lines: (c, s) => Kana.pt ? ptLines(c, s, Kana.pt) : null}, // pt-BR; pt-PT reads the same for now
  {code: 'zh', match: l => /^zh\b/.test(l), ensure: Kana.ensureZh, lines: (c, s) => Kana.zh ? zhLines(c, s, Kana.zh) : null}, // zh-Hans, zh-Hant, zh-TW read the same
  {code: 'ar', match: l => /^ar\b/.test(l), ensure: Kana.ensureAr, lines: (c, s) => Kana.ar ? arLines(c, s, Kana.ar) : null},
  {code: 'id', match: l => /^id\b/.test(l), ensure: Kana.ensureId, lines: (c, s) => idLines(c, s, Kana.idE)}, // every e reads ə until the table arrives
  {code: 'vi', match: l => /^vi\b/.test(l), ensure: Kana.ensureVi, lines: viLines},
  {code: 'th', match: l => /^th\b/.test(l), ensure: Kana.ensureTh, lines: (c, s) => Kana.th ? thLines(c, s, Kana.th) : null},
  {code: 'hi', match: l => /^hi\b/.test(l), ensure: Kana.ensureHi, lines: hiLines},
  {code: 'it', match: l => /^it\b/.test(l), ensure: Kana.ensureIt, lines: itLines},
  {code: 'de', match: l => /^de\b/.test(l), ensure: Kana.ensureDe, lines: (c, s) => deLines(c, s, Kana.de)}, // spelling rules until the dictionary arrives
];

export const langFor = (subtitleLang: string | undefined): Lang | undefined => LANGS.find(l => l.match(subtitleLang ?? ''));
