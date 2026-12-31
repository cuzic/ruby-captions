// A language pack's line in the settings UIs (the popup, the panel on the player), for any pack: an element with data-pack="<id>" gets
// the pack's state (role=status), a download / retry button and a delete button, and in the popup a link to the pack's licence.
// The service worker does the work (install.ts); the state comes back through chrome.storage.local's packs.
import {PACK, type PackRequest} from '../messages';
import {PACKS} from './catalog';
import {bundled, isReady, stateOf, STALL_MS, type PackStates} from './store';

export const askPack = (op: PackRequest['op'], id: string) =>
  void chrome.runtime.sendMessage({type: PACK, op, id} satisfies PackRequest).catch(e => console.debug('ruby-captions: pack', e));

export const packSize = (id: string) => `${(PACKS[id]!.files.reduce((n, f) => n + f.bytes, 0) / 1e6).toFixed(1)} MB`;

const FAILED = {network: 'ダウンロードできませんでした', integrity: '辞書の中身が目録と合いませんでした', storage: '辞書を保存できませんでした', stopped: 'ダウンロードが途中で止まりました'};
/** What the pack's line says, the label of its download button (null: none), whether to offer deleting it. on: the feature using it is on. */
export function packLine(id: string, packs: PackStates | undefined, on: boolean, online = navigator.onLine): {text: string; get: string | null; del: boolean} {
  if (bundled(id)) return {text: '辞書は拡張に入っています', get: null, del: false};
  const st = stateOf(packs?.[id]);
  if (!st) return {text: `辞書（${packSize(id)}）は入っていません`, get: on ? 'ダウンロード' : null, del: false};
  if (st.status === 'downloading') return {text: `辞書をダウンロード中 ${Math.floor(st.done / st.total * 100)}%`, get: null, del: false};
  if (st.status === 'ready') return isReady(id, packs) ? {text: '辞書は準備できています', get: null, del: true} : {text: '辞書は古い版です', get: '更新', del: true};
  return {text: st.reason === 'network' && !online ? 'オフラインです' : FAILED[st.reason], get: '再試行', del: st.reason === 'storage'}; // storage: some files may be left
}

/** A press on a pack line's button: asks the service worker. Whether it was one. */
export function packPress(target: Element): boolean {
  const b = target.closest<HTMLElement>('button[data-op]'), id = b?.closest<HTMLElement>('[data-pack]')?.dataset.pack;
  if (id) askPack(b!.dataset.op as PackRequest['op'], id);
  return !!id;
}

/** Fills every [data-pack] under root, now and when the packs change; on(id): whether the feature using it is on. Returns the repaint
 *  to call when that changes. */
export function watchPacks(root: ParentNode, on: (id: string) => boolean): () => void {
  let packs: PackStates | undefined, timer = 0, loaded = false; // nothing shown before the states are read
  const page = location.protocol === 'chrome-extension:'; // the licences are not web-accessible: linked from the popup only
  const paint = () => {
    if (!loaded) return;
    for (const e of root.querySelectorAll<HTMLElement>('[data-pack]')) {
      const id = e.dataset.pack!;
      if (e.dataset.shown !== id) { e.replaceChildren(); e.dataset.shown = id; } // the meanings' line changes pack with the subtitle language
      if (!PACKS[id]) continue;
      if (!e.firstChild) e.innerHTML = `<span role="status"></span> <button type="button" data-op="install"></button> <button type="button" data-op="remove">辞書を削除</button>`
        + (page ? ` <a href="/${PACKS[id]!.license}" target="_blank">出典</a>` : '');
      const l = packLine(id, packs, on(id)), get = e.querySelector<HTMLElement>('[data-op=install]')!;
      e.querySelector('[role=status]')!.textContent = l.text;
      get.textContent = l.get ?? '';
      get.hidden = !l.get;
      e.querySelector<HTMLElement>('[data-op=remove]')!.hidden = !l.del;
    }
    for (const e of root.querySelectorAll<HTMLElement>('[data-pack-size]')) e.textContent = packSize(e.dataset.packSize!);
    clearTimeout(timer);
    if (Object.values(packs ?? {}).some(st => st.status === 'downloading')) timer = window.setTimeout(paint, STALL_MS / 4); // a stopped one shows as failed
  };
  chrome.storage.local.get('packs').then(g => { packs = g.packs as PackStates | undefined; loaded = true; paint(); }, e => console.debug('ruby-captions: packs', e));
  chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch.packs) { packs = ch.packs.newValue as PackStates | undefined; loaded = true; paint(); } });
  return paint;
}
