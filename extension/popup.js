(async () => {
  const S = globalThis.CaptionGearSettings;
  const $ = id => document.getElementById(id);
  let s = await S.load();
  const key = t => t.lang + (t.cc ? ':cc' : '');

  // Language list comes from the open Netflix tab (only it knows the current movie's tracks).
  let info = null;
  try {
    const [tab] = await browser.tabs.query({active: true, currentWindow: true});
    info = await browser.tabs.sendMessage(tab.id, {type: 'caption-gear:tracks'});
  } catch (e) { /* not a Netflix tab: no content script answers */ }

  const sel = $('second');
  let missing = false; // remembered language absent from this movie: keep it unless the user picks another
  if (!info || !info.movieId) {
    sel.disabled = true;
    $('note').textContent = 'Netflix の再生ページで開いてください';
  } else {
    if (!info.tracks.length) $('note').textContent = '字幕の一覧がまだ届いていません。再生が始まってから開き直してください';
    for (const t of info.tracks.sort((a, b) => a.label.localeCompare(b.label))) sel.add(new Option((t.label || t.lang) + (t.cc ? ' (CC)' : ''), key(t)));
    if (s.second && !info.tracks.some(t => key(t) === key(s.second))) {
      missing = true;
      $('note').textContent = `この動画には前回の言語（${s.second.lang}${s.second.cc ? ' CC' : ''}）がないので、2 本目はオフです`;
    }
  }
  sel.value = s.second ? key(s.second) : '';
  if (sel.selectedIndex < 0) sel.value = '';
  document.querySelector(`input[name=position][value=${s.position}]`).checked = true;
  $('fontScale').value = s.fontScale;
  $('fontScaleOut').textContent = `${s.fontScale}%`;
  $('offsetMs').value = s.offsetMs;
  $('defaultRate').value = s.defaultRate;

  const save = async () => {
    const v = sel.value;
    s = S.clean({
      second: sel.disabled || missing ? s.second : v ? {lang: v.replace(/:cc$/, ''), cc: v.endsWith(':cc')} : null,
      position: document.querySelector('input[name=position]:checked').value,
      fontScale: $('fontScale').value,
      offsetMs: $('offsetMs').value,
      defaultRate: $('defaultRate').value,
    });
    $('fontScaleOut').textContent = `${s.fontScale}%`;
    await S.save(s);
  };
  sel.addEventListener('change', () => { missing = false; $('note').textContent = ''; }, true);
  document.body.addEventListener('input', save);
  document.body.addEventListener('change', save);
})();
