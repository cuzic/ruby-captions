// Settings shared by the popup and the content script, stored as "settings" in storage.local.
(() => {
  const DEFAULTS = {second: null, position: 'top', fontScale: 100, offsetMs: 0, defaultRate: 1};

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
    };
  }

  const load = async () => clean((await browser.storage.local.get('settings')).settings);
  const save = s => browser.storage.local.set({settings: clean(s)});

  const api = {DEFAULTS, clean, load, save};
  if (typeof module === 'object' && module.exports) module.exports = api;
  else globalThis.CaptionGearSettings = api;
})();
