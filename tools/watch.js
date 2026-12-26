// One-line state for polling: path | video element # | time | duration | rate | our subtitle | native subtitle
const v = document.querySelector('video');
const h = [...document.querySelectorAll('[data-uia=player] > div')].find(d => d.shadowRoot);
window.__vids = window.__vids || new WeakMap(); window.__n = window.__n || 0;
if (v && !__vids.has(v)) __vids.set(v, ++window.__n);
return [location.pathname, v ? __vids.get(v) : null, v && +v.currentTime.toFixed(1), v && Math.round(v.duration), v && v.playbackRate, h ? h.shadowRoot.querySelector('.sub').textContent.slice(0, 20) : null, document.querySelector('.player-timedtext') ? document.querySelector('.player-timedtext').innerText.slice(0, 20) : ''].join(' | ');
