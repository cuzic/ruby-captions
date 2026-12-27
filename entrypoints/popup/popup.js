import '../../lib/settings.js';

(async () => {
  const S = globalThis.RubyCaptionsSettings;
  const $ = id => document.getElementById(id);
  let s = await S.load();
  const key = t => t.lang + (t.cc ? ':cc' : '');

  // Language list comes from the open Netflix tab (only it knows the current movie's tracks).
  let info = null, tab = null;
  try {
    // Saya (Android Chrome shell) has no toolbar and opens the popup as a tab, naming the page's tab in ?tab=
    const asked = Number(new URLSearchParams(location.search).get('tab'));
    tab = asked ? await chrome.tabs.get(asked) : (await chrome.tabs.query({active: true, currentWindow: true}))[0];
    info = await chrome.tabs.sendMessage(tab.id, {type: 'ruby-captions:tracks'});
  } catch (e) { /* not a Netflix tab, or a tab opened before the extension was installed */ }

  const sel = $('second');
  let missing = false; // remembered language absent from this movie: keep it unless the user picks another
  if (!info || !info.movieId) {
    sel.disabled = true;
    // tab.url is visible because the content script's host permission covers Netflix
    $('note').textContent = /^https:\/\/www\.netflix\.com\/watch\//.test(tab && tab.url || '')
      ? 'ページを再読み込みしてください' : 'Netflix の再生ページで開いてください';
  } else {
    if (!info.tracks.length) $('note').textContent = '字幕の一覧を取れていません。ページを再読み込みしてください';
    else if (info.failed) $('note').textContent = '2 本目の字幕を取得できませんでした。ページを再読み込みしてください';
    for (const t of info.tracks.sort((a, b) => a.label.localeCompare(b.label))) sel.add(new Option((t.label || t.lang) + (t.cc ? ' (CC)' : ''), key(t)));
    if (s.second && !info.tracks.some(t => key(t) === key(s.second))) {
      missing = true;
      if (info.tracks.length) $('note').textContent = `この動画には前回の言語（${s.second.lang}${s.second.cc ? ' CC' : ''}）がないので、2 本目はオフです`;
    }
  }
  sel.value = s.second ? key(s.second) : '';
  if (sel.selectedIndex < 0) sel.value = '';
  document.querySelector(`input[name=position][value=${s.position}]`).checked = true;
  $('fontScale').value = s.fontScale;
  $('fontScaleOut').textContent = `${s.fontScale}%`;
  $('offsetMs').value = s.offsetMs;
  $('defaultRate').value = s.defaultRate;
  $('kana').value = s.kana;
  $('skip').value = s.skip;
  for (const k of ['edge', 'subBg', 'kanaColor']) $(k).value = s[k];
  for (const k of ['link', 'prep', 'rhythm', 'gestures', 'speedButton', 'transcript', 'kanaBold', 'shade', 'outside']) $(k).checked = s[k];
  $('kanaScale').value = s.kanaScale;
  $('kanaScaleOut').textContent = `${s.kanaScale}%`;

  const save = async () => {
    const v = sel.value;
    s = S.clean({
      second: sel.disabled || missing ? s.second : v ? {lang: v.replace(/:cc$/, ''), cc: v.endsWith(':cc')} : null,
      position: document.querySelector('input[name=position]:checked').value,
      fontScale: $('fontScale').value,
      offsetMs: $('offsetMs').value,
      defaultRate: $('defaultRate').value,
      kana: $('kana').value,
      skip: Number($('skip').value),
      link: $('link').checked,
      prep: $('prep').checked,
      rhythm: $('rhythm').checked,
      gestures: $('gestures').checked,
      speedButton: $('speedButton').checked,
      transcript: $('transcript').checked,
      edge: $('edge').value, subBg: $('subBg').value, kanaColor: $('kanaColor').value,
      kanaBold: $('kanaBold').checked, shade: $('shade').checked, outside: $('outside').checked,
      kanaScale: $('kanaScale').value,
    });
    $('fontScaleOut').textContent = `${s.fontScale}%`;
    $('kanaScaleOut').textContent = `${s.kanaScale}%`;
    await S.save(s);
  };
  sel.addEventListener('change', () => { missing = false; $('note').textContent = ''; }, true);
  document.body.addEventListener('input', save);
  document.body.addEventListener('change', save);
})();
