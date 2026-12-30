import * as S from '../../lib/settings';
import type {Second} from '../../lib/settings';
import {TRACKS, type TracksReply, type TracksRequest} from '../../lib/messages';
import {askPack, packPress, watchPacks} from '../../lib/packs/ui';

const TAPS = ['tapL', 'tapC', 'tapR', 'dblL', 'dblC', 'dblR'] as const;

(async () => {
  // every id below is an <input> or <select>: value / checked are all we touch
  const $ = (id: string) => document.getElementById(id) as HTMLInputElement;
  // the lists come from Settings.CHOICES, as the panel on the player does
  for (const k of ['kana', 'enAccent', 'skip', 'zhRuby', 'hanjaGlyph', 'edge', 'subBg', 'kanaColor', 'side', ...TAPS] as const)
    for (const [v, , label] of S.CHOICES[k]) (document.getElementById(k) as HTMLSelectElement).add(new Option(label, String(v)));
  let s = await S.load();
  const key = (t: Second) => t.lang + (t.cc ? ':cc' : '');

  // Language list comes from the open Netflix tab (only it knows the current movie's tracks).
  let info: TracksReply | null = null, tab: chrome.tabs.Tab | undefined;
  try {
    // Saya (Android Chrome shell) has no toolbar and opens the popup as a tab, naming the page's tab in ?tab=
    const asked = Number(new URLSearchParams(location.search).get('tab'));
    tab = asked ? await chrome.tabs.get(asked) : (await chrome.tabs.query({active: true, currentWindow: true}))[0];
    info = await chrome.tabs.sendMessage(tab!.id!, {type: TRACKS} satisfies TracksRequest);
  } catch (e) { /* not a Netflix tab, or a tab opened before the extension was installed */ }

  const sel = document.getElementById('second') as HTMLSelectElement;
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
    if (s.second && !info.tracks.some(t => key(t) === key(s.second!))) {
      missing = true;
      if (info.tracks.length) $('note').textContent = `この動画には前回の言語（${s.second.lang}${s.second.cc ? ' CC' : ''}）がないので、2 本目はオフです`;
    }
  }
  sel.value = s.second ? key(s.second) : '';
  if (sel.selectedIndex < 0) sel.value = '';
  document.querySelector<HTMLInputElement>(`input[name=position][value=${s.position}]`)!.checked = true;
  $('fontScale').value = String(s.fontScale);
  $('fontScaleOut').textContent = `${s.fontScale}%`;
  $('offsetMs').value = String(s.offsetMs);
  $('defaultRate').value = String(s.defaultRate);
  $('kana').value = s.kana;
  $('enAccent').value = s.enAccent;
  $('skip').value = String(s.skip);
  for (const k of ['zhRuby', 'hanjaGlyph', 'edge', 'subBg', 'kanaColor', 'side', ...TAPS] as const) $(k).value = s[k];
  for (const k of ['link', 'enCasualT', 'koSmall', 'koHanja', 'esTrill', 'frNasal', 'ptNasal', 'hiAsp', 'idSchwa', 'viTone', 'thTone', 'arThroat', 'itVoiced', 'zhTone', 'jaAccent', 'prep', 'rhythm', 'gestures', 'speedButton', 'transcript', 'kanaBold', 'shade', 'outside'] as const) $(k).checked = s[k];
  $('kanaScale').value = String(s.kanaScale);
  $('lineHeight').value = String(s.lineHeight);
  $('lineHeightOut').textContent = `${s.lineHeight}%`;
  $('sideWidth').value = String(s.sideWidth);
  $('sideWidthOut').textContent = `${s.sideWidth}%`;
  $('kanaScaleOut').textContent = `${s.kanaScale}%`;

  const save = async () => {
    const v = sel.value;
    s = S.clean({
      second: sel.disabled || missing ? s.second : v ? {lang: v.replace(/:cc$/, ''), cc: v.endsWith(':cc')} : null,
      position: document.querySelector<HTMLInputElement>('input[name=position]:checked')!.value,
      fontScale: $('fontScale').value,
      offsetMs: $('offsetMs').value,
      defaultRate: $('defaultRate').value,
      kana: $('kana').value,
      enAccent: $('enAccent').value,
      skip: Number($('skip').value),
      link: $('link').checked, enCasualT: $('enCasualT').checked, koSmall: $('koSmall').checked, koHanja: $('koHanja').checked, hanjaGlyph: $('hanjaGlyph').value, esTrill: $('esTrill').checked, frNasal: $('frNasal').checked, ptNasal: $('ptNasal').checked, hiAsp: $('hiAsp').checked, idSchwa: $('idSchwa').checked, viTone: $('viTone').checked, thTone: $('thTone').checked, arThroat: $('arThroat').checked, itVoiced: $('itVoiced').checked, zhTone: $('zhTone').checked, zhRuby: $('zhRuby').value, jaAccent: $('jaAccent').checked,
      prep: $('prep').checked,
      rhythm: $('rhythm').checked,
      gestures: $('gestures').checked,
      speedButton: $('speedButton').checked,
      transcript: $('transcript').checked,
      edge: $('edge').value, subBg: $('subBg').value, kanaColor: $('kanaColor').value, side: $('side').value,
      kanaBold: $('kanaBold').checked, shade: $('shade').checked, outside: $('outside').checked,
      kanaScale: $('kanaScale').value, lineHeight: $('lineHeight').value,
      ...Object.fromEntries(TAPS.map(k => [k, $(k).value])),
      sideWidth: $('sideWidth').value,
    });
    $('fontScaleOut').textContent = `${s.fontScale}%`;
    $('kanaScaleOut').textContent = `${s.kanaScale}%`;
    $('lineHeightOut').textContent = `${s.lineHeight}%`;
    $('sideWidthOut').textContent = `${s.sideWidth}%`;
    await S.save(s);
  };
  // only the chosen language's kana rules: English's (liaison, weak words ...) or Korean's (small finals)
  const rules = () => {
    const v = sel.value, r = S.rulesFor(sel.disabled || missing ? s.second : v ? {lang: v.replace(/:cc$/, ''), cc: false} : null);
    for (const e of document.querySelectorAll<HTMLElement>(S.RULE_SELECTOR)) e.hidden = !e.classList.contains(r ?? '-');
  };
  rules();
  sel.addEventListener('change', () => { missing = false; $('note').textContent = ''; rules(); }, true);
  document.body.addEventListener('input', save);
  document.body.addEventListener('change', save);

  // language packs (lib/packs/ui.ts): turning a feature on downloads its pack if it is not there, turning it off keeps it
  const packOn = (id: string) => Object.entries(S.PACK_OF).some(([k, p]) => p === id && $(k).checked);
  const paintPacks = watchPacks(document, packOn);
  document.body.addEventListener('change', e => {
    const p = S.PACK_OF[(e.target as HTMLElement).id as keyof S.Settings];
    if (p) { if (packOn(p)) askPack('install', p); paintPacks(); }
  });
  document.body.addEventListener('click', e => packPress(e.target as Element));
})();
