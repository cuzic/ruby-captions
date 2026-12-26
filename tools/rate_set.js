const v = document.querySelector('video');
window.__rc = window.__rc || 0;
if (!window.__rl) { window.__rl = 1; v.addEventListener('ratechange', () => window.__rc++); }
v.playbackRate = Number(arguments[0]);
window.__t0 = [v.currentTime, performance.now()];
return 'set ' + arguments[0];
