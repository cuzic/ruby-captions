// The popup: the settings form (lib/form.ts, the same as the panel on the player), the second subtitle's list from the open player's tab.
import * as S from '../../lib/settings';
import {TRACKS, type TracksReply, type TracksRequest} from '../../lib/messages';
import {FORM_HTML, fillTracks, initForm, trackNote} from '../../lib/form';
import {SITES, titleIn} from '../../lib/sites';

(async () => {
  const root = document.querySelector<HTMLElement>('main')!;
  root.innerHTML = FORM_HTML;
  let s = await S.load(), tab: chrome.tabs.Tab | undefined;
  // Saya (Android Chrome shell) has no toolbar and opens the popup as a tab, naming the page's tab in ?tab=
  const asked = Number(new URLSearchParams(location.search).get('tab'));
  try { tab = asked ? await chrome.tabs.get(asked) : (await chrome.tabs.query({active: true, currentWindow: true}))[0]; } catch { /* closed */ }
  const onSite = (url: string) => SITES.some(s => url.startsWith(`https://${s.host}/`) && titleIn(s, new URL(url).pathname) !== null);

  // Language list comes from the open player's tab (only it knows the current movie's tracks).
  const ask = async (): Promise<TracksReply | null> => {
    try { return await chrome.tabs.sendMessage(tab!.id!, {type: TRACKS} satisfies TracksRequest); } catch { return null; } // not a player's tab, or opened before the extension was installed
  };
  const showTracks = (info: TracksReply | null) => {
    // tab.url is visible because the content script's host permission covers every site
    const player = !!info?.movieId || onSite(tab?.url ?? '');
    fillTracks(root, info, player ? trackNote(info, s) : `${SITES.map(s => s.name).join('・')} の再生ページで開いてください`);
    root.querySelector<HTMLElement>('[data-reload]')!.hidden = !player;
    sync(s);
  };

  const sync = initForm(root, {
    settings: () => s,
    change: part => { s = S.clean({...s, ...part}); sync(s); void S.save(s); },
    // the page learns the title's tracks as it loads: reload it, then ask again until it has them
    reload: async () => {
      if (!tab?.id) return;
      root.querySelector('.note')!.textContent = '再読み込み中…';
      await chrome.tabs.reload(tab.id);
      for (let i = 0; i < 30; i++) {
        await new Promise(r => setTimeout(r, 1000));
        const info = await ask();
        if (info?.listed || i === 29) { showTracks(info); return; }
      }
    },
  }, 'click');
  showTracks(await ask());
})();
