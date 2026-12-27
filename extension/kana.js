// Bundled by build.mjs: exposes en-kana to the content script.
import {annotate, parseCmudict} from 'en-kana';

let dict = null;
globalThis.CaptionGearKana = {
  annotate,
  // the dictionary (3.6 MB) is read only when kana is first needed
  loadDict: () => (dict ??= fetch(chrome.runtime.getURL('cmudict.dict')).then(r => r.text()).then(parseCmudict)),
};
