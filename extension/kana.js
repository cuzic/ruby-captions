// Bundled by build.mjs: exposes en-kana to the content script.
import {annotate, parseCmudict} from 'en-kana';

let dict = null, ranks = null;
globalThis.RubyCaptionsKana = {
  annotate,
  // the dictionary (3.6 MB) is read only when kana is first needed
  loadDict: () => (dict ??= fetch(chrome.runtime.getURL('cmudict.dict')).then(r => r.text()).then(parseCmudict)),
  // basic words (NGSL): word form -> rank of its lemma, 1 = most frequent
  loadRanks: () => (ranks ??= fetch(chrome.runtime.getURL('ngsl.txt')).then(r => r.text())
    .then(t => new Map(t.trim().split('\n').flatMap((line, i) => line.split(' ').map(w => [w, i + 1]))))),
};
