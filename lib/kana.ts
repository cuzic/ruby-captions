// Kana needs en-kana's dictionary, the basic word list and the kana font: ensure() readies all three, once.
import {parseCmudict, type Dict} from 'en-kana';

export let dict: Dict | null = null; // CMUdict (3.6 MB)
export let ranks: Map<string, number> | null = null; // basic words (NGSL): word form -> rank of its lemma, 1 = most frequent
let started = false;

// onLoad: after each of the two arrives (things drawn without them need drawing again)
export function ensure(onLoad: () => void) {
  if (started) return;
  started = true;
  addFont();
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
