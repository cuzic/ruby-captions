// Content script (ISOLATED world): playback speed keys and the second subtitle overlay.
(() => {
  const CDN = /^https:\/\/[a-z0-9.-]+\.oca\.nflxvideo\.net\//;
  const {parseVtt, activeCues} = globalThis.CaptionGearVtt;
  const Settings = globalThis.CaptionGearSettings;
  const CSS = `
    .wrap{position:absolute;inset:0;container-type:size;font-family:system-ui,sans-serif}
    .sub{position:absolute;top:8%;left:5%;right:5%;text-align:center;color:#fff;font-size:calc(3.6cqh * var(--scale, 1));line-height:1.4;
      text-shadow:0 0 .12em #000,0 0 .12em #000,.04em .04em .08em #000}
    .sub.bottom{top:auto;bottom:4%}
    rt{font-size:.5em}
    .osd{position:absolute;top:13%;right:3%;padding:.2em .6em;border-radius:.3em;background:rgba(0,0,0,.65);color:#fff;
      font-size:3cqh;opacity:0;transition:opacity .2s}
    .osd.on{opacity:1}`;

  const tracksByMovie = new Map();
  let movieId = null, loadedFor = null, gen = 0, cues = [], shown = null, visible = true;
  let host = null, box = null, osd = null, osdTimer = 0, video = null;
  let settings = Settings.DEFAULTS, rateVideo = null; // rateVideo: element the default rate was set on
  let failed = false; // every CDN URL of the current pick failed; shown in the popup

  Settings.load().then(s => { apply(s); }, e => console.debug('caption-gear: settings', e));
  chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch.settings) apply(Settings.clean(ch.settings.newValue)); });

  function apply(s) {
    const old = settings.second;
    settings = s;
    styleBox();
    if (JSON.stringify(old) !== JSON.stringify(s.second)) { reset(); if (movieId) load(); }
  }

  // Popup asks for the current movie's languages; only what the popup needs leaves this script.
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!msg || msg.type !== 'caption-gear:tracks') return;
    const seen = new Set();
    const tracks = (tracksByMovie.get(movieId) || [])
      .filter(t => !t.forced && !t.none && t.urls.length)
      .filter(t => { const k = t.lang + (t.cc ? ':cc' : ''); return !seen.has(k) && seen.add(k); })
      .map(t => ({lang: t.lang, cc: t.cc, label: t.label}));
    sendResponse({movieId, tracks, failed}); // Chrome ignores a returned Promise here
  });

  window.addEventListener('message', e => {
    const d = e.data;
    if (e.source !== window || !d || d.source !== 'caption-gear-main' || d.type !== 'tracks' || !Array.isArray(d.tracks)) return;
    // the page can post anything here: keep only well-typed fields
    tracksByMovie.set(String(d.movieId), d.tracks.filter(t => t && typeof t === 'object').map(t => ({
      lang: String(t.lang || ''), label: String(t.label || ''), cc: !!t.cc, forced: !!t.forced, none: !!t.none,
      urls: Array.isArray(t.urls) ? t.urls.filter(u => typeof u === 'string' && CDN.test(u)) : [],
    })));
    if (String(d.movieId) === movieId) load();
  });

  window.addEventListener('keydown', e => {
    if (e.ctrlKey || e.altKey || e.metaKey || !movieId || !video) return;
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    let rate;
    if (e.key === '[') rate = video.playbackRate - 0.1;
    else if (e.key === ']') rate = video.playbackRate + 0.1;
    else if (e.key === 'r' || e.key === 'R') rate = 1;
    else if (e.key === 'v' || e.key === 'V') { visible = !visible; shown = null; showOsd(visible ? '2 本目の字幕: 表示' : '2 本目の字幕: 非表示'); }
    else return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (rate !== undefined) video.playbackRate = Math.min(3, Math.max(0.25, Math.round(rate * 10) / 10));
  }, true);

  function tick() {
    requestAnimationFrame(tick);
    const m = location.pathname.match(/^\/watch\/(\d+)/);
    const id = m ? m[1] : null;
    if (id !== movieId) { movieId = id; video = null; reset(); if (id) load(); }
    if (!id) return;
    if (!host || !host.isConnected) attach();
    if (!video || !video.isConnected) findVideo();
    if (!video || !box) return;
    // a new movie or a replaced <video> starts at 1.0, so set the default rate again
    if (rateVideo !== video && video.readyState >= 1) { rateVideo = video; video.playbackRate = settings.defaultRate; }
    const now = visible ? activeCues(cues, video.currentTime - settings.offsetMs / 1000) : [];
    const key = now.map(c => c.start).join();
    if (key !== shown) { shown = key; render(now); }
  }

  function attach() {
    const player = document.querySelector('[data-uia="player"]');
    if (!player) return;
    // a previous copy of this script (before an extension update) leaves its overlay behind
    for (const old of player.querySelectorAll(':scope > [data-caption-gear]')) old.remove();
    host = document.createElement('div');
    host.dataset.captionGear = '';
    host.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:1';
    const root = host.attachShadow({mode: 'open'});
    const style = document.createElement('style');
    style.textContent = CSS;
    const wrap = document.createElement('div');
    wrap.className = 'wrap';
    box = document.createElement('div');
    box.className = 'sub';
    osd = document.createElement('div');
    osd.className = 'osd';
    wrap.append(box, osd);
    root.append(style, wrap);
    player.append(host);
    styleBox();
    shown = null;
  }

  function styleBox() {
    if (!box) return;
    box.classList.toggle('bottom', settings.position === 'bottom');
    box.style.setProperty('--scale', settings.fontScale / 100);
  }

  function findVideo() {
    video = document.querySelector('[data-uia="player"] video') || document.querySelector('video');
    if (video) video.addEventListener('ratechange', onRate); // same function: re-adding is a no-op
  }

  function onRate(e) { showOsd(`${e.target.playbackRate}×`); }

  function render(now) {
    box.replaceChildren(...now.flatMap(c => c.lines.map(line => {
      const div = document.createElement('div');
      for (const s of line) {
        if (s.base === undefined) { div.append(s.text); continue; }
        const ruby = document.createElement('ruby');
        const rt = document.createElement('rt');
        rt.textContent = s.rt;
        ruby.append(s.base, rt);
        div.append(ruby);
      }
      return div;
    })));
  }

  function showOsd(text) {
    if (!osd) return;
    osd.textContent = text;
    osd.classList.add('on');
    clearTimeout(osdTimer);
    osdTimer = setTimeout(() => osd.classList.remove('on'), 1000);
  }

  function reset() { loadedFor = null; gen++; cues = []; shown = null; failed = false; }

  async function load() {
    if (loadedFor === movieId) return;
    const tracks = tracksByMovie.get(movieId) || [];
    const want = settings.second;
    if (!want) return;
    const pick = tracks.find(t => t.lang === want.lang && t.cc === want.cc && !t.forced && !t.none && t.urls.length);
    if (!pick) return; // a later manifest for this movie may still bring it
    loadedFor = movieId;
    const myGen = gen;
    for (const url of pick.urls) {
      try {
        const res = await fetch(url, {credentials: 'omit'});
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const text = await res.text();
        if (myGen !== gen) return;
        cues = parseVtt(text);
        shown = null;
        failed = false;
        console.debug('caption-gear: second subtitle', pick.lang, pick.label, cues.length, 'cues');
        return;
      } catch (err) {
        console.debug('caption-gear: subtitle fetch failed, trying next CDN', err);
      }
    }
    if (myGen === gen) { loadedFor = null; failed = true; }
  }

  requestAnimationFrame(tick);
})();
