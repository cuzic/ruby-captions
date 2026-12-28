// Kana needs the kana font, and for English en-kana's dictionary and the basic word list, for German the IPA dictionary:
// ensure() readies what a language needs, once each.
import {parseCmudict, type Dict} from 'en-kana';
import {parseDeData, type DeData} from './de';

export let dict: Dict | null = null; // CMUdict (3.6 MB)
export let ranks: Map<string, number> | null = null; // basic words (NGSL): word form -> rank of its lemma, 1 = most frequent
export let de: DeData | null = null; // German: what the spelling rules say wrong, and compound parts (Wiktionary)
const started = new Set<string>();

// onLoad: after each file arrives (things drawn without it need drawing again)
export function ensure(lang: 'en' | 'ko' | 'de', onLoad: () => void) {
  addFont();
  if (started.has(lang)) return;
  started.add(lang);
  if (lang === 'de') {
    fetch(chrome.runtime.getURL('de.txt')).then(r => r.text())
      .then(t => { de = parseDeData(t); onLoad(); }, e => console.debug('ruby-captions: de.txt', e));
    return;
  }
  if (lang !== 'en') return;
  fetch(chrome.runtime.getURL('cmudict.dict')).then(r => r.text()).then(t => { dict = parseCmudict(t); onLoad(); }, e => console.debug('ruby-captions: dictionary', e));
  fetch(chrome.runtime.getURL('ngsl.txt')).then(r => r.text())
    .then(t => { ranks = new Map(t.trim().split('\n').flatMap((line, i) => line.split(' ').map(w => [w, i + 1] as const))); onLoad(); },
      e => console.debug('ruby-captions: ngsl', e));
}

// @font-face is ignored inside a shadow root, so the font is declared on the page.
function addFont() {
  if (document.getElementById('ruby-captions-fonts')) return;
  const st = document.createElement('style');
  st.id = 'ruby-captions-fonts';
  st.textContent = `@font-face{font-family:RubyCaptionsKana;src:url(${chrome.runtime.getURL('fonts/kana-multi.woff2')}) format("woff2")}`;
  (document.head || document.documentElement).append(st);
}
