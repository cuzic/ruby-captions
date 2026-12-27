// en-kana's dictionary and the basic word list, each fetched once, when kana is first needed.
import {parseCmudict, type Dict} from 'en-kana';

let dict: Promise<Dict> | null = null, ranks: Promise<Map<string, number>> | null = null;
// the dictionary (3.6 MB)
export const loadDict = () => (dict ??= fetch(chrome.runtime.getURL('cmudict.dict')).then(r => r.text()).then(parseCmudict));
// basic words (NGSL): word form -> rank of its lemma, 1 = most frequent
export const loadRanks = () => (ranks ??= fetch(chrome.runtime.getURL('ngsl.txt')).then(r => r.text())
  .then(t => new Map(t.trim().split('\n').flatMap((line, i) => line.split(' ').map(w => [w, i + 1] as const)))));
