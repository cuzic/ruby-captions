const v = document.querySelector('video');
const [c0, p0] = window.__t0;
const m = document.body.innerText.match(/Error Code[^\n]*|M7375/);
return {rate: v.playbackRate, mediaPerWall: +((v.currentTime - c0) / ((performance.now() - p0) / 1000)).toFixed(2), paused: v.paused, ratechanges: window.__rc, err: m ? m[0] : null, path: location.pathname};
