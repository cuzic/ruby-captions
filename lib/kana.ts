// Exposes en-kana to the content script.
import {annotate, parseCmudict} from 'en-kana';

let dict: ReturnType<typeof loadDict> | null = null, ranks: ReturnType<typeof loadRanks> | null = null;
// the dictionary (3.6 MB) is read only when kana is first needed
const loadDict = () => fetch(chrome.runtime.getURL('cmudict.dict')).then(r => r.text()).then(parseCmudict);
// basic words (NGSL): word form -> rank of its lemma, 1 = most frequent
const loadRanks = () => fetch(chrome.runtime.getURL('ngsl.txt')).then(r => r.text())
  .then(t => new Map(t.trim().split('\n').flatMap((line, i) => line.split(' ').map(w => [w, i + 1] as const))));

// shortcut: content.js (still JS) reads this as a global; W5/W6 turn it into an imported ensure().
Object.assign(globalThis, {RubyCaptionsKana: {annotate, loadDict: () => (dict ??= loadDict()), loadRanks: () => (ranks ??= loadRanks())}});
