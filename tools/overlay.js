const h = [...document.querySelectorAll('[data-uia=player] > div')].find(d => d.shadowRoot);
const b = h.shadowRoot.querySelector('.sub'); const v = document.querySelector('video');
return {cls: b.className, scale: b.style.getPropertyValue('--scale'), font: getComputedStyle(b).fontSize, bottom: getComputedStyle(b).bottom, html: b.innerHTML, rate: v.playbackRate, t: v.currentTime};
