// Content script (ISOLATED world): playback speed keys and the second subtitle overlay.
(() => {
  const CDN = /^https:\/\/[a-z0-9.-]+\.oca\.nflxvideo\.net\//;
  const {parseVtt, activeCues, repeatCues, overlapText} = globalThis.RubyCaptionsVtt;
  const Settings = globalThis.RubyCaptionsSettings;
  const Kana = globalThis.RubyCaptionsKana;
  const CSS = `
    .wrap{position:absolute;inset:0;container-type:size;font-family:system-ui,sans-serif}
    .sub,.osd,.spd,.panel,.tr,.shade{--vh:min(100cqh,56.25cqw);--vtop:calc((100cqh - var(--vh)) / 2)} /* the 16:9 video's height and top inside the player (portrait phones) */
    .sub{position:absolute;top:calc(var(--vtop) + var(--vh) * .08);left:5%;right:5%;text-align:center;color:#fff;font-size:calc(var(--vh) * .036 * var(--scale, 1));line-height:1.4;
      text-shadow:0 0 .12em #000,0 0 .12em #000,.04em .04em .08em #000}
    .sub.bottom{top:auto;bottom:calc(var(--vtop) + var(--vh) * .04)}
    rt{font-size:.5em}
    .sub.k{line-height:calc(1.4 + 1.1 * var(--kscale, 1))}
    .k ruby{ruby-align:center;margin:0 .12em}
    .k rt{font-family:RubyCaptionsKana,sans-serif;font-size:calc(.55em * var(--kscale, 1));white-space:nowrap;color:#ffe9a8}
    .k .l1{font-size:.7em;opacity:.7}.k .l3{font-size:1.12em;font-weight:700;color:#fff}
    .k .sq{display:inline-block;transform-origin:center}
    .k ruby.lk{position:relative}
    .k ruby.lk::after{content:'';position:absolute;left:calc(100% + .26em);bottom:-.08em;width:.8em;height:.32em;transform:translateX(-50%);
      border:solid #8fd3ff;border-width:0 .09em .09em;border-radius:0 0 .5em .5em / 0 0 .32em .32em} /* liaison: a big arc in the gap to the next word, unlike ツ̯'s small U+032F */
    /* legibility choices (settings edge / subBg / kanaColor / kanaBold / shade / outside) */
    .stroke{text-shadow:none;-webkit-text-stroke:.12em #000;paint-order:stroke fill}
    .stroke rt{-webkit-text-stroke:max(3px, .22em) #000}
    .stroke.k .l1,.stroke.k .t1{opacity:1} /* opacity would fade the outline too; size alone marks the weak syllables */
    .bgline>div{width:fit-content;margin:0 auto;padding:0 .35em;border-radius:.25em;background:rgba(0,0,0,.6)}
    .bgkana.k rt{padding:0 .15em;border-radius:.25em;background:rgba(0,0,0,.65)}
    .kc-white.k rt{color:#fff}.kc-cyan.k rt{color:#9ff3ff}
    .kbold.k rt{font-weight:700}
    .shade{position:absolute;left:0;right:0;top:var(--vtop);height:calc(var(--vh) * .4);background:linear-gradient(rgba(0,0,0,.65),transparent);opacity:0;transition:opacity .3s}
    .shade.bottom{top:auto;bottom:var(--vtop);background:linear-gradient(transparent,rgba(0,0,0,.65))}
    .shade.on{opacity:1}
    @container (orientation: portrait) {
      .sub.out{top:auto;bottom:calc(100cqh - var(--vtop) + 1.5cqh)} /* in the black band above the video */
      .shade.out{display:none}
    }
    .k .t1{font-size:.85em;opacity:.8}.k .t3{font-weight:700}
    .k.flat .l1,.k.flat .l3,.k.flat .t1,.k.flat .t3{font-size:1em;opacity:1;font-weight:400;color:inherit}
    .k .prep{display:inline-block;margin-right:.12em;padding:0 .1em;font-size:.75em;line-height:1.1;color:#8fd3ff;outline:1px dashed #8fd3ff;outline-offset:1px;border-radius:3px}
    .osd{position:absolute;top:calc(var(--vtop) + var(--vh) * .13);right:3%;padding:.2em .6em;border-radius:.3em;background:rgba(0,0,0,.65);color:#fff;
      font-size:calc(var(--vh) * .03);opacity:0;transition:opacity .2s}
    .osd.on{opacity:1}
    .spd{position:absolute;right:3%;top:calc(var(--vtop) + var(--vh) * .42);pointer-events:auto;font:600 calc(var(--vh) * .04) system-ui,sans-serif;
      min-width:3.2em;min-height:2.2em;border-radius:1.1em;border:1px solid rgba(255,255,255,.6);background:rgba(0,0,0,.6);color:#fff;
      opacity:0;visibility:hidden;transition:opacity .2s,visibility .2s}
    .spd.on{opacity:1;visibility:visible}
    .panel{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(94%,32em);max-height:92cqh;overflow-y:auto;box-sizing:border-box;
      padding:.6em .9em .8em;border-radius:.7em;background:rgba(18,18,18,.95);color:#fff;pointer-events:auto;
      font:calc(max(var(--vh), 55cqh) * .032) system-ui,sans-serif;display:none;overscroll-behavior:contain}
    .panel.on{display:block}
    .tr{display:none;position:absolute;left:4%;right:4%;top:calc(var(--vtop) + var(--vh) + 2cqh);bottom:17cqh;overflow-y:auto;scrollbar-width:none;overscroll-behavior:contain;pointer-events:auto;touch-action:pan-y;
      color:#fff;font-size:calc(var(--vh) * .06 * var(--scale, 1));line-height:1.45;
      -webkit-mask-image:linear-gradient(#000 80%,transparent);mask-image:linear-gradient(#000 80%,transparent)}
    @container (orientation: portrait) { .tr.on{display:block} .wrap.top>*{--vtop:0px} .wrap.top>.sub{display:none} } /* only the room under a portrait video; .top: video pinned up, and the lines below already show the current one (outside keeps .sub above the video) */
    .tr .cue{padding:.3em .5em;border-radius:.4em;opacity:.5;transition:opacity .2s}
    .tr .cue.cur{opacity:1;background:rgba(255,255,255,.1)}
    .tr.big .cue{font-size:1.5em;opacity:1}
    .tr .ja{font-size:.75em;line-height:1.4;color:#ddd}
    .tr.k .cue{line-height:calc(1.4 + 1.1 * var(--kscale, 1))}
    .panel h3{font-size:1em;font-weight:600;margin:.7em 0 .35em;color:#bbb}
    .panel .row{display:flex;flex-wrap:wrap;gap:.4em}
    .panel button{font:inherit;min-width:3.4em;min-height:2.3em;padding:0 .8em;border:0;border-radius:1.15em;background:#3a3a3a;color:#fff}
    .panel button.cur,.panel button[aria-pressed=true]{background:#e50914}
    .panel input{display:block;width:100%;margin:.5em 0 0;accent-color:#e50914}
    .panel .head{display:flex;justify-content:space-between;align-items:center}
    .panel .head b{font-size:1.1em}`;

  const tracksByMovie = new Map();
  let movieId = null, loadedFor = null, gen = 0, cues = [], shown = null, visible = true;
  let host = null, box = null, osd = null, osdTimer = 0, video = null, spd = null, panel = null, spdTimer = 0, tr = null, trKey = null, shade = null;
  const RATES = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3];
  const KANA = [['full', '詳細'], ['lite', '簡易'], ['off', 'なし']];
  const SKIP = [[0, '全部に付ける'], [1, '弱い語'], [500, '+基本 500'], [1000, '+基本 1000'], [2000, '+基本 2000']];
  const CHOICES = {edge: [['shadow', 'ぼかし'], ['stroke', 'くっきり']], subBg: [['none', 'なし'], ['kana', 'カナだけ'], ['line', '行ごと']],
    kanaColor: [['yellow', '黄'], ['white', '白'], ['cyan', '水色']], below: [['lines', '前後の行'], ['pair', '日本語つき'], ['big', '今の行を大きく']]};
  const pinTop = document.createElement('style'); // page-level: moves Netflix's own video, outside our shadow root
  let settings = Settings.DEFAULTS, rateVideo = null; // rateVideo: element the default rate was set on
  let failed = false; // every CDN URL of the current pick failed; shown in the popup
  let ranks = null; // basic word ranks (NGSL), for settings.skip
  let jaCues = [], jaFor = null; // settings.below 'pair': Netflix's Japanese subtitle and the movie it is for
  let dict = null; // CMUdict for katakana ruby, loaded once an English second subtitle is shown
  // English second subtitle with kana on
  const demo = location.hash.includes('rc-demo'); // read at load: Netflix rewrites the URL later
  const kanaOn = () => settings.kana !== 'off' && (demo || !!settings.second && /^en\b/.test(settings.second.lang));

  Settings.load().then(s => { apply(s); }, e => console.debug('ruby-captions: settings', e));
  chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch.settings) apply(Settings.clean(ch.settings.newValue)); });

  function apply(s) {
    const old = settings.second;
    settings = s;
    styleBox();
    shown = null; // kana mode or cue may have changed
    ensureDict();
    syncSpeed();
    if (JSON.stringify(old) !== JSON.stringify(s.second)) { reset(); if (movieId) load(); }
    loadJa();
  }

  // Popup asks for the current movie's languages; only what the popup needs leaves this script.
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!msg || msg.type !== 'ruby-captions:tracks') return;
    const seen = new Set();
    const tracks = (tracksByMovie.get(movieId) || [])
      .filter(t => !t.forced && !t.none && t.urls.length)
      .filter(t => { const k = t.lang + (t.cc ? ':cc' : ''); return !seen.has(k) && seen.add(k); })
      .map(t => ({lang: t.lang, cc: t.cc, label: t.label}));
    sendResponse({movieId, tracks, failed}); // Chrome ignores a returned Promise here
  });

  window.addEventListener('message', e => {
    const d = e.data;
    if (e.source !== window || !d || d.source !== 'ruby-captions-main' || d.type !== 'tracks' || !Array.isArray(d.tracks)) return;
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
    else if (e.key === 'v' || e.key === 'V') { visible = !visible; shown = null; syncSpeed(); showOsd(visible ? '2 本目の字幕: 表示' : '2 本目の字幕: 非表示'); }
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
    if (key !== shown) { shown = key; trKey = null; render(now); }
    if (settings.transcript && cues.length) {
      const t = video.currentTime - settings.offsetMs / 1000;
      const i = Math.max(0, cues.findLastIndex(c => c.start <= t));
      if (i !== trKey) { trKey = i; transcript(i, now); }
    } else if (tr && tr.childElementCount) tr.replaceChildren();
  }

  // Portrait: the lines around now, under the video. Rebuilt when the current line changes.
  function transcript(i, now) {
    tr.classList.toggle('on', settings.transcript);
    tr.classList.toggle('k', !!(kanaOn() && dict));
    tr.classList.toggle('flat', !settings.rhythm);
    tr.style.setProperty('--scale', settings.fontScale / 100);
    tr.style.setProperty('--kscale', settings.kanaScale / 100);
    look(tr);
    const big = settings.below === 'big', from = big ? i : Math.max(0, i - 1);
    tr.classList.toggle('big', big);
    tr.replaceChildren(...cues.slice(from, big ? i + 1 : i + 40).map((c, j) => {
      const div = document.createElement('div');
      div.className = now.includes(c) ? 'cue cur' : 'cue';
      div.dataset.i = from + j;
      div.append(...cueLines(c));
      const ja = settings.below === 'pair' && overlapText(jaCues, c);
      if (ja) div.append(Object.assign(document.createElement('div'), {className: 'ja', textContent: ja}));
      return div;
    }));
    tr.scrollTop = 0; // scrolled ahead to peek: back to now when the line changes
  }

  function attach() {
    const player = document.querySelector('[data-uia="player"]');
    if (!player) return;
    // a previous copy of this script (before an extension update) leaves its overlay behind
    for (const old of player.querySelectorAll(':scope > [data-ruby-captions]')) old.remove();
    host = document.createElement('div');
    host.dataset.rubyCaptions = '';
    host.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:10'; // above Netflix's controls: only our button and panel take touches
    const root = host.attachShadow({mode: 'open'});
    const style = document.createElement('style');
    style.textContent = CSS;
    const wrap = document.createElement('div');
    wrap.className = 'wrap';
    box = document.createElement('div');
    box.className = 'sub';
    osd = document.createElement('div');
    osd.className = 'osd';
    spd = document.createElement('button');
    spd.className = 'spd';
    spd.setAttribute('aria-label', '画面の設定');
    panel = document.createElement('div');
    panel.className = 'panel';
    const choice = key => CHOICES[key].map(([v, l]) => `<button data-c="${key}" data-v="${v}">${l}</button>`).join('');
    const toggle = (key, label) => `<button data-t="${key}" aria-pressed="false">${label}</button>`;
    panel.innerHTML = `<div class="head"><b>ruby-captions</b><button data-close>閉じる</button></div>
      <h3>英語のカナ</h3><div class="row">${KANA.map(([v, l]) => `<button data-kana="${v}">${l}</button>`).join('')}</div>
      <h3>カナを付けない語</h3><div class="row">${SKIP.map(([v, l]) => `<button data-skip="${v}">${l}</button>`).join('')}</div>
      <h3>表示と操作</h3><div class="row">${toggle('link', 'リエゾン')}${toggle('rhythm', '文のリズム')}${toggle('prep', '口の準備（ナ・ウ）')}${toggle('gestures', 'ジェスチャ')}${toggle('transcript', '前後の字幕（縦向き）')}</div>
      <h3>下の欄</h3><div class="row">${choice('below')}</div>
      <h3 class="rate"></h3><div class="row">${RATES.map(r => `<button data-r="${r}">${r}×</button>`).join('')}</div>
      <input class="rate" type="range" min="0.25" max="3" step="0.05" aria-label="再生速度">
      <h3>2 本目の字幕</h3><div class="row"><button data-show aria-pressed="true">表示する</button></div>
      <h3 class="ks"></h3><input class="ks" type="range" min="50" max="250" step="10" aria-label="カナの大きさ">
      <h3>縁取り</h3><div class="row">${choice('edge')}</div>
      <h3>字幕の背景</h3><div class="row">${choice('subBg')}</div>
      <h3>カナの色</h3><div class="row">${choice('kanaColor')}</div>
      <h3>見やすさ</h3><div class="row">${toggle('kanaBold', 'カナを太字')}${toggle('shade', '映像を暗く')}${toggle('outside', '縦向きは動画の上に')}</div>`;
    // pointerup, not click: Netflix cancels the touch, so a tap never becomes a click
    spd.addEventListener('pointerup', () => { panel.classList.toggle('on'); syncSpeed(); showSpd(); });
    panel.addEventListener('pointerup', e => {
      const d = e.target.closest('button')?.dataset;
      if (!d) return;
      if ('close' in d) panel.classList.remove('on');
      else if (d.r) setRate(Number(d.r));
      else if ('show' in d) { visible = !visible; shown = null; syncSpeed(); }
      else if (d.kana) change({kana: d.kana});
      else if (d.c) change({[d.c]: d.v});
      else if (d.skip) change({skip: Number(d.skip)});
      else if (d.t) change({[d.t]: !settings[d.t]});
    });
    panel.querySelector('input.rate').addEventListener('input', e => setRate(Number(e.target.value)));
    panel.querySelector('input.ks').addEventListener('input', e => change({kanaScale: Number(e.target.value)}));
    // keep our taps from Netflix (it would pause or show its controls) and from gestures.js;
    // touchmove too: Netflix's mobile player calls preventDefault on it, which stops the panel from scrolling
    for (const t of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'touchstart', 'touchmove', 'touchend', 'dblclick'])
      for (const el of [spd, panel]) el.addEventListener(t, e => e.stopPropagation());
    tr = document.createElement('div');
    tr.className = 'tr';
    let downX = 0; // .tr has touch-action:pan-y: a sideways swipe ends in pointerup; scrolling ends in pointercancel, so it is no tap
    tr.addEventListener('pointerdown', e => { downX = e.clientX; });
    tr.addEventListener('pointerup', e => {
      const dx = e.clientX - downX;
      // swipe left: the next line; right: back to the start of the line showing, or the one before it
      const i = Math.abs(dx) < 40 ? Number(e.target.closest('.cue')?.dataset.i) // tap a line: jump to it
        : dx < 0 ? trKey + 1 : tr.querySelector('.cue.cur') ? trKey - 1 : trKey;
      const c = cues[i];
      if (c) window.postMessage({source: 'ruby-captions-iso', type: 'seek', toMs: Math.round(c.start * 1000 + settings.offsetMs)}, location.origin);
    });
    for (const t of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'touchstart', 'touchmove', 'touchend', 'dblclick']) tr.addEventListener(t, e => e.stopPropagation());
    shade = document.createElement('div');
    shade.className = 'shade';
    wrap.append(shade, box, tr, osd, spd, panel); // panel last: it covers the transcript
    root.append(style, wrap);
    player.append(host);
    styleBox();
    shown = null;
  }

  function styleBox() {
    if (!box) return;
    box.classList.toggle('bottom', settings.position === 'bottom');
    box.classList.toggle('flat', !settings.rhythm);
    box.style.setProperty('--scale', settings.fontScale / 100);
    box.style.setProperty('--kscale', settings.kanaScale / 100);
    box.classList.toggle('out', settings.outside);
    shade.classList.toggle('bottom', settings.position === 'bottom');
    shade.classList.toggle('out', settings.outside);
    // portrait with the transcript: pin Netflix's video to the top so the lines below get the rest of the screen
    const top = settings.transcript && !settings.outside;
    box.parentElement.classList.toggle('top', top);
    pinTop.textContent = top ? '@media (orientation:portrait){[data-uia="video-canvas"]{bottom:auto!important;height:56.25vw!important}}' : '';
    if (!pinTop.isConnected) document.head.append(pinTop);
    look(box);
    if (tr) look(tr);
  }

  // The legibility settings both the overlay and the transcript follow.
  function look(el) {
    el.classList.toggle('stroke', settings.edge === 'stroke');
    el.classList.toggle('bgline', settings.subBg === 'line' && el === box); // the transcript has its own black
    el.classList.toggle('bgkana', settings.subBg === 'kana');
    for (const c of ['white', 'cyan']) el.classList.toggle(`kc-${c}`, settings.kanaColor === c);
    el.classList.toggle('kbold', settings.kanaBold);
  }

  function findVideo() {
    video = document.querySelector('[data-uia="player"] video') || document.querySelector('video');
    if (video) video.addEventListener('ratechange', onRate); // same function: re-adding is a no-op
  }

  function onRate(e) { showOsd(`${e.target.playbackRate}×`); syncSpeed(); }

  // saved like the popup does; storage.onChanged then applies it here and in gestures.js
  function change(part) { Settings.save({...settings, ...part}).catch(e => console.debug('ruby-captions: save', e)); }

  // Settings button (MX Player style): shows for a few seconds after the player is touched (or the mouse moves over it)
  function setRate(r) { if (video) video.playbackRate = Math.min(3, Math.max(0.25, Math.round(r * 100) / 100)); }
  function syncSpeed() {
    if (!spd) return;
    const r = video ? video.playbackRate : 1;
    spd.textContent = `⚙ ${r}×`;
    panel.querySelector('h3.rate').textContent = `再生速度 ${r}×`;
    panel.querySelector('input.rate').value = r;
    panel.querySelector('h3.ks').textContent = `カナの大きさ ${settings.kanaScale}%`;
    panel.querySelector('input.ks').value = settings.kanaScale;
    for (const b of panel.querySelectorAll('button[data-r]')) b.classList.toggle('cur', Number(b.dataset.r) === r);
    for (const b of panel.querySelectorAll('button[data-kana]')) b.classList.toggle('cur', b.dataset.kana === settings.kana);
    for (const b of panel.querySelectorAll('button[data-skip]')) b.classList.toggle('cur', Number(b.dataset.skip) === settings.skip);
    for (const b of panel.querySelectorAll('button[data-c]')) b.classList.toggle('cur', settings[b.dataset.c] === b.dataset.v);
    for (const b of panel.querySelectorAll('button[data-t]')) b.setAttribute('aria-pressed', String(!!settings[b.dataset.t]));
    panel.querySelector('button[data-show]').setAttribute('aria-pressed', String(visible));
  }
  function showSpd() {
    if (!spd) return;
    if (!settings.speedButton) { spd.classList.remove('on'); panel.classList.remove('on'); return; }
    syncSpeed();
    spd.classList.add('on');
    clearTimeout(spdTimer);
    spdTimer = setTimeout(function hide() {
      if (panel.classList.contains('on')) { spdTimer = setTimeout(hide, 3000); return; }
      spd.classList.remove('on');
    }, 3000);
  }
  for (const t of ['pointerdown', 'mousemove'])
    window.addEventListener(t, e => {
      if (!movieId || !host || !host.parentNode || !host.parentNode.contains(e.target)) return;
      if (t === 'pointerdown' && e.target !== host) panel.classList.remove('on'); // a touch outside our panel closes it
      showSpd();
    }, true);

  function render(now) {
    const k = kanaOn() && dict;
    box.classList.toggle('k', !!k);
    box.replaceChildren(...now.flatMap(cueLines));
    shade.classList.toggle('on', settings.shade && now.length > 0);
    if (k) squeeze();
  }

  function cueLines(c) {
    if (kanaOn() && dict) return kanaLines(c);
    return c.lines.map(line => {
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
    });
  }

  // One cue: words get ruby with per-syllable sizes; punctuation and unknown words stay plain.
  function kanaLines(cue) {
    const texts = cue.lines.map(line => line.map(s => s.text ?? s.base).join('').replace(/\u2019/g, "'")); // I’m -> I'm, one word
    // CC sound descriptions like [laughs] are not speech: no kana, and not part of the sentence
    const SOUND = /\[[^\]]*\]/g;
    const words = Kana.annotate(texts.map(t => t.replace(SOUND, ' ')).join('\n'), dict, {link: settings.link}); // one cue = one sentence context
    let wi = 0;
    return texts.map(text => {
      const div = document.createElement('div');
      for (const tok of text.match(/\[[^\]]*\]|[A-Za-z']+|[^A-Za-z'[]+|\[/g) || []) {
        const w = /^[A-Za-z']/.test(tok) ? words[wi++] : null;
        if (!w || !w.syllables) { div.append(tok); continue; }
        const ruby = document.createElement('ruby');
        const rt = document.createElement('rt');
        const top = Math.max(...w.syllables.map(s => s.level));
        const linked = w.link || words[wi - 2]?.link; // liaison changes these kana: always show them
        if (linked || !skipRuby(tok, top)) {
          if (settings.prep && w.prep) rt.append(span('prep', w.prep));
          for (const s of w.syllables) rt.append(span(`l${s.level}`, settings.kana === 'lite' ? s.lite : s.kana));
        }
        ruby.className = `t${top}` + (w.link ? ' lk' : '');
        ruby.append(tok, rt);
        div.append(ruby);
      }
      return div;
    });
  }

  // Easy words get no kana (the empty rt keeps the line height): weak words, and the most basic words.
  function skipRuby(word, level) {
    if (settings.skip >= 1 && level === 1) return true;
    const r = settings.skip > 1 && ranks && ranks.get(word.toLowerCase());
    return !!r && r <= settings.skip;
  }

  // Kana wider than its word would push the words apart: narrow it to the word's width, down to 70%.
  function squeeze() {
    for (const ruby of box.querySelectorAll('ruby')) {
      const rt = ruby.querySelector('rt');
      rt.style.display = 'none'; // the word box is as wide as its kana, so measure the word alone
      const base = ruby.getBoundingClientRect().width;
      rt.style.display = '';
      const w = rt.getBoundingClientRect().width;
      if (!base || w <= base) continue;
      const s = Math.max(0.7, base / w);
      const sq = span('sq', '');
      sq.append(...rt.childNodes);
      sq.style.transform = `scaleX(${s})`;
      sq.style.margin = `0 ${-w * (1 - s) / 2}px`; // shrink the space it takes, not only how it looks
      rt.append(sq);
    }
  }

  function span(cls, text) {
    const e = document.createElement('span');
    e.className = cls;
    e.textContent = text;
    return e;
  }

  function ensureDict() {
    if (!kanaOn() || dict) return;
    addFonts();
    Kana.loadDict().then(d => { dict = d; shown = null; trKey = null; }, e => console.debug('ruby-captions: dictionary', e));
    Kana.loadRanks().then(r => { ranks = r; shown = null; trKey = null; }, e => console.debug('ruby-captions: ngsl', e));
  }

  // @font-face is ignored inside a shadow root, so the fonts are declared on the page.
  function addFonts() {
    if (document.getElementById('ruby-captions-fonts')) return;
    const st = document.createElement('style');
    st.id = 'ruby-captions-fonts';
    st.textContent = `@font-face{font-family:RubyCaptionsKana;src:url(${chrome.runtime.getURL('fonts/kana-multi.woff2')}) format("woff2")}`;
    (document.head || document.documentElement).append(st);
  }

  globalThis.RubyCaptionsOsd = showOsd; // gestures.js shows its levels here

  function showOsd(text) {
    if (!osd) return;
    osd.textContent = text;
    osd.classList.add('on');
    clearTimeout(osdTimer);
    osdTimer = setTimeout(() => osd.classList.remove('on'), 1000);
  }

  function reset() { loadedFor = null; gen++; cues = []; shown = null; failed = false; jaCues = []; jaFor = null; }

  async function load() {
    loadJa();
    if (loadedFor === movieId) return;
    if (demo) return loadDemo();
    const tracks = tracksByMovie.get(movieId) || [];
    const want = settings.second;
    if (!want) return;
    const pick = tracks.find(t => t.lang === want.lang && t.cc === want.cc && !t.forced && !t.none && t.urls.length);
    if (!pick) return; // a later manifest for this movie may still bring it
    loadedFor = movieId;
    const myGen = gen;
    try {
      const text = await fetchFirst(pick.urls);
      if (myGen !== gen) return;
      cues = parseVtt(text);
      ensureDict();
      shown = null;
      failed = false;
      console.debug('ruby-captions: second subtitle', pick.lang, pick.label, cues.length, 'cues');
    } catch { if (myGen === gen) { loadedFor = null; failed = true; } }
  }

  // settings.below 'pair': Netflix's Japanese subtitle, shown under each line below the video (not with #rc-demo)
  async function loadJa() {
    if (settings.below !== 'pair' || demo || !movieId || jaFor === movieId) return;
    const ja = (tracksByMovie.get(movieId) || []).filter(t => /^ja\b/.test(t.lang) && !t.forced && !t.none && t.urls.length).sort((a, b) => a.cc - b.cc)[0];
    if (!ja) return; // a later manifest may bring it
    jaFor = movieId;
    const myGen = gen;
    try {
      const text = await fetchFirst(ja.urls);
      if (myGen === gen) { jaCues = parseVtt(text); trKey = null; }
    } catch { if (myGen === gen) jaFor = null; }
  }

  // The first CDN URL that answers; throws when none does.
  async function fetchFirst(urls) {
    for (const url of urls) {
      try {
        const res = await fetch(url, {credentials: 'omit'});
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return await res.text();
      } catch (err) {
        console.debug('ruby-captions: subtitle fetch failed, trying next CDN', err);
      }
    }
    throw new Error('no CDN answered');
  }

  // #rc-demo: the bundled English test subtitle instead of Netflix's, looped over 4 hours
  async function loadDemo() {
    loadedFor = movieId;
    const myGen = gen;
    try {
      const text = await (await fetch(chrome.runtime.getURL('demo.vtt'))).text();
      if (myGen !== gen) return;
      cues = repeatCues(parseVtt(text), 40, 4 * 3600);
      ensureDict();
      shown = null;
    } catch (err) { console.debug('ruby-captions: demo subtitle', err); if (myGen === gen) loadedFor = null; }
  }

  requestAnimationFrame(tick);
})();
