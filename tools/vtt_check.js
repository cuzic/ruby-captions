const m = Object.values(window.__probe.manifests)[0];
const v = document.querySelector('video');
const rows = m.tracks.filter(t => !t.none).map(t => [t.lang, t.type, t.forced ? 'F' : '', t.hydrated ? 'H' : '-', t.vttUrl ? 'VTT' : '', t.profiles.join('|')].join(' '));
const ja = m.tracks.find(t => t.lang === 'ja' && t.vttUrl && !t.forced);
const en = m.tracks.find(t => t.lang === 'en' && t.vttUrl);
const get = async t => { if (!t) return null; try { const r = await fetch(t.vttUrl); const s = await r.text(); return {status: r.status, len: s.length, head: s.slice(0, 300)}; } catch (e) { return {pageFetchError: String(e)}; } };
return Promise.all([get(ja), get(en)]).then(([j, e]) => ({playing: v && !v.paused, t: v && v.currentTime, rows, ja: j, en: e, jaUrlHost: ja && new URL(ja.vttUrl).host}));
