// Whether the kana font (kana-multi.woff2) loaded: en-kana's small hiragana th / dh / f / (Indian) l are private-use glyphs in it (U+E100-E103).
// Until it is known to have failed they are used; if it fails, render.ts writes plain hiragana (plainHiragana in en-kana).
export const pua = {ok: true};
