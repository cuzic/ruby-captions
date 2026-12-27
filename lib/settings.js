// Settings shared by the popup and the content script, stored as "settings" in storage.local.
const api = (() => {
  const DEFAULTS = {second: null, position: 'top', fontScale: 100, offsetMs: 0, defaultRate: 1, kana: 'full', kanaScale: 100, prep: true, rhythm: true, gestures: true, speedButton: true, transcript: true,
    edge: 'stroke', subBg: 'none', kanaColor: 'yellow', kanaBold: false, shade: false, outside: false, skip: 500, link: true, below: 'lines'};
  const SKIPS = [0, 1, 500, 1000, 2000];
  const pick = (v, ok, d) => ok.includes(v) ? v : d;

  const num = (v, lo, hi, d) => {
    const n = typeof v === 'number' ? v : parseFloat(v);
    return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
  };

  // Storage is a trust boundary (other code or old versions may have written it): always clean.
  function clean(s) {
    s = s && typeof s === 'object' ? s : {};
    const sec = s.second;
    return {
      second: sec && typeof sec.lang === 'string' && sec.lang ? {lang: sec.lang, cc: !!sec.cc} : null,
      position: s.position === 'bottom' ? 'bottom' : 'top',
      fontScale: Math.round(num(s.fontScale, 50, 200, DEFAULTS.fontScale)),
      offsetMs: Math.round(num(s.offsetMs, -2000, 2000, DEFAULTS.offsetMs)),
      defaultRate: Math.round(num(s.defaultRate, 0.25, 3, DEFAULTS.defaultRate) * 100) / 100,
      kana: ['off', 'full', 'lite'].includes(s.kana) ? s.kana : DEFAULTS.kana, // katakana ruby on an English second subtitle
      kanaScale: Math.round(num(s.kanaScale, 50, 250, DEFAULTS.kanaScale)), // ruby size, % of the default
      prep: s.prep !== false, // silent ナ-row / ウ cue before word-initial l / r
      rhythm: s.rhythm !== false, // sizes by sentence stress; off: kana and words all one size
      gestures: s.gestures !== false, // touch gestures on the player (gestures.js)
      transcript: s.transcript !== false, // portrait: lines around now under the video
      below: pick(s.below, ['lines', 'pair', 'big'], DEFAULTS.below), // what the lines under the video show: around now / each with its Japanese / only now, big
      speedButton: s.speedButton !== false,
      edge: pick(s.edge, ['shadow', 'stroke'], DEFAULTS.edge), // shadow: soft glow; stroke: a hard black outline
      subBg: pick(s.subBg, ['none', 'kana', 'line'], DEFAULTS.subBg), // dark box behind the kana or whole lines
      kanaColor: pick(s.kanaColor, ['yellow', 'white', 'cyan'], DEFAULTS.kanaColor),
      kanaBold: s.kanaBold === true,
      shade: s.shade === true, // darken the video under the subtitles
      skip: SKIPS.includes(s.skip) ? s.skip : DEFAULTS.skip, // no ruby: 0 none, 1 weak words, N weak words + the N most basic words
      outside: s.outside === true,
      link: s.link !== false, // liaison across words in the kana // portrait: subtitles in the black band above the video // the settings button (speed, kana, rhythm ...) on the player
    };
  }

  const load = async () => clean((await chrome.storage.local.get('settings')).settings);
  const save = s => chrome.storage.local.set({settings: clean(s)});

  const api = {DEFAULTS, SKIPS, clean, load, save};
  return api;
})();
globalThis.RubyCaptionsSettings = api; // read by the content script and the popup
export const {DEFAULTS, SKIPS, clean, load, save} = api;
