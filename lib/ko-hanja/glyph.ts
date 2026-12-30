// The form a Korean hanja (學, 敎, 爲) is shown in: Japanese shinjitai (学, 教, 為), simplified Chinese (学, 教, 为) or traditional as in Taiwan
// (學, 教, 為). The table is chars.tsv (tools/ko-hanja-dict.ts, from OpenCC and Unihan); a hanja it lacks is shown as it is.
import type {KoHanjaData} from './data.ts';

export type HanjaForm = 'jp' | 'hans' | 'hant'; // Settings.hanjaGlyph
export const HANJA_FORMS: readonly HanjaForm[] = ['jp', 'hans', 'hant']; // jp is the default
/** The lang of a hanja span, so the font draws the form chosen. */
export const HANJA_LANG: Record<HanjaForm, string> = {jp: 'ja', hans: 'zh-Hans', hant: 'zh-Hant'};

/** The hanja (one or more) in the form chosen; compatibility ideographs (U+F900..) as their unified ones. */
export const hanjaGlyph = (d: KoHanjaData, han: string, form: HanjaForm): string =>
  [...han.normalize('NFKC')].map(c => d.glyph.get(c)?.[HANJA_FORMS.indexOf(form)] ?? c).join('');
