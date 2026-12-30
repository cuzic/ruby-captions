// Service worker: relays the content script's calls to the Saya bridge (an Android Chrome shell's extension), and installs language packs
// (lib/packs/install.ts). Content scripts cannot message another extension themselves.
import {PACK, SAYA, SAYA_OPS} from '../lib/messages';
import {install, refresh, remove, type Deps} from '../lib/packs/install';
import {PACKS} from '../lib/packs/catalog';

export default defineBackground(() => {
  const SAYA_BRIDGE = 'oogkekedolpdokkkpfhihcdgokpkcjbg'; // fixed by Saya's signing key
  const OPS = new Set<string>(SAYA_OPS);
  const deps: Deps = {area: chrome.storage.local, fetch: (...a) => fetch(...a)};

  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!msg || sender.id !== chrome.runtime.id) return;
    if (msg.type === PACK && PACKS[msg.id] && (msg.op === 'install' || msg.op === 'remove')) {
      (msg.op === 'install' ? install(msg.id, deps) : remove(msg.id, deps.area)).then(sendResponse, e => sendResponse({status: 'error', reason: 'storage', error: String(e)}));
      return true;
    }
    if (msg.type !== SAYA || !OPS.has(msg.op)) return;
    chrome.runtime.sendMessage(SAYA_BRIDGE, {op: msg.op, args: msg.args || {}})
      .then(sendResponse, e => sendResponse({ok: false, error: String(e && e.message || e)})); // no bridge: plain Chrome
    return true;
  });
  // a pack of another rev (the extension was updated) or one cut off is fetched again without asking
  const again = () => void refresh(deps).catch(() => {});
  chrome.runtime.onInstalled.addListener(again);
  chrome.runtime.onStartup.addListener(again);
});
