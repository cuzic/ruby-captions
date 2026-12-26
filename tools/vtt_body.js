const m = Object.values(window.__probe.manifests)[0];
const ja = m.tracks.find(t => t.lang === 'ja' && t.vttUrl && !t.forced && t.type === 'subtitles');
const v = document.querySelector('video');
return fetch(ja.vttUrl).then(r => r.text()).then(s => {
  const body = s.split('\n\n').filter(b => /-->/.test(b));
  return {playing: !v.paused, t: v.currentTime, cues: body.length, sample: body.slice(20, 26), rubyish: body.filter(b => /<ruby|<rt|（.+）|\(.+\)/.test(b)).slice(0, 4), tags: [...new Set((s.match(/<[^>]+>/g) || []).map(x => x.replace(/[ .].*$/, '')))].slice(0, 20), position: body.filter(b => /line:|position:|vertical:/.test(b)).slice(0, 3)};
});
