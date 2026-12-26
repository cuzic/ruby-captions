const h = [...document.querySelectorAll('[data-uia=player] > div')].find(d => d.shadowRoot);
const v = document.querySelector('video');
const nat = [...document.querySelectorAll('.player-timedtext')].map(e => e.innerText).join('/');
return {t: +v.currentTime.toFixed(1), ours: h ? h.shadowRoot.querySelector('.sub').innerHTML : null, native: nat};
