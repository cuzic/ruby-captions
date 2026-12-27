// Service worker: relays the content script's calls to the Saya bridge (an Android Chrome shell's extension).
// Content scripts cannot message another extension themselves.
export default defineBackground(() => {
  const SAYA_BRIDGE = 'oogkekedolpdokkkpfhihcdgokpkcjbg'; // fixed by Saya's signing key
  const OPS = new Set(['saya.hello', 'display.brightness', 'audio.volume']);

  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!msg || msg.type !== 'ruby-captions:saya' || sender.id !== chrome.runtime.id || !OPS.has(msg.op)) return;
    chrome.runtime.sendMessage(SAYA_BRIDGE, {op: msg.op, args: msg.args || {}})
      .then(sendResponse, e => sendResponse({ok: false, error: String(e && e.message || e)})); // no bridge: plain Chrome
    return true;
  });
});
