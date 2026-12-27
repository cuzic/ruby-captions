// WebVTT parser for Netflix subtitles. A cue is {start, end, lines}; a line is a list of
// segments, each {text} or {base, rt} (ruby). Netflix sends ruby as <c><c>漢字</c><c>(かな)</c></c>.
const api = (() => {
  const ENT = {amp: '&', lt: '<', gt: '>', nbsp: '\u00a0', lrm: '', rlm: '', quot: '"', apos: "'"};
  const decode = s => s
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => e[0] !== '#' ? (e in ENT ? ENT[e] : m)
      : String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1))))
    .replace(/[\u200e\u200f]/g, '');
  const seconds = s => s.split(':').reduce((acc, p) => acc * 60 + Number(p), 0);
  const textOf = n => typeof n === 'string' ? n : n.kids.map(textOf).join('');

  function parseVtt(vtt) {
    const cues = [];
    for (const block of vtt.replace(/\r/g, '').split(/\n{2,}/)) {
      if (/^\s*NOTE\b/.test(block)) continue;
      const lines = block.split('\n');
      const i = lines.findIndex(l => l.includes('-->'));
      const m = i >= 0 && lines[i].match(/^\s*([\d:.]+)\s+-->\s+([\d:.]+)/);
      if (!m) continue;
      const cueLines = parseCueText(lines.slice(i + 1).join('\n'));
      if (cueLines.length) cues.push({start: seconds(m[1]), end: seconds(m[2]), lines: cueLines});
    }
    return cues.sort((a, b) => a.start - b.start);
  }

  function parseCueText(body) {
    const root = {kids: []};
    const stack = [root];
    for (const tok of body.match(/<[^>]*>|[^<]+/g) || []) {
      const top = stack[stack.length - 1];
      if (tok[0] !== '<') top.kids.push(decode(tok));
      else if (tok[1] === '/') { if (stack.length > 1) stack.pop(); }
      else if (/^<(c|i|b|u|v|lang|ruby|rt)\b/.test(tok)) { const n = {kids: []}; top.kids.push(n); stack.push(n); }
      // anything else (<00:01.000> timestamps) carries no text
    }

    const segs = [];
    const walk = n => {
      if (typeof n === 'string') { segs.push({text: n}); return; }
      const k = n.kids.filter(x => x !== '');
      if (k.length === 2 && typeof k[0] !== 'string' && typeof k[1] !== 'string') {
        const base = textOf(k[0]);
        const rt = textOf(k[1]).match(/^[(（](.+)[)）]$/);
        if (rt && base && !base.includes('\n')) { segs.push({base, rt: rt[1]}); return; }
      }
      n.kids.forEach(walk);
    };
    root.kids.forEach(walk); // ruby only inside a tag, so a top-level "…(笑)" stays text

    const out = [[]];
    for (const s of segs) {
      if (s.text === undefined) { out[out.length - 1].push(s); continue; }
      s.text.split('\n').forEach((part, i) => {
        if (i) out.push([]);
        if (part) out[out.length - 1].push({text: part});
      });
    }
    return out.filter(line => line.some(s => s.base || s.text.trim()));
  }

  // Cues showing at time t, in start order.
  function activeCues(cues, t) {
    let lo = 0, hi = cues.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (cues[mid].start <= t) lo = mid + 1; else hi = mid; }
    const out = [];
    // shortcut: looks back 8 cues for overlaps, enough for Netflix subtitles; widen if long overlaps appear
    for (let i = lo - 1; i >= 0 && i >= lo - 8; i--) if (cues[i].end > t) out.unshift(cues[i]);
    return out;
  }

  // The cues again and again, `period` seconds apart, until `until` seconds: the #rc-demo subtitle loops.
  function repeatCues(cues, period, until) {
    const out = [];
    for (let k = 0; k * period < until; k++) for (const c of cues) out.push({...c, start: c.start + k * period, end: c.end + k * period});
    return out;
  }

  // Plain text of the cues overlapping `c` in time: the Japanese line under an English one.
  const overlapText = (cues, c) => cues.filter(o => o.start < c.end && o.end > c.start)
    .map(o => o.lines.map(l => l.map(s => s.text ?? s.base).join('')).join(' ')).join(' ');

  const api = {parseVtt, activeCues, repeatCues, overlapText};
  return api;
})();
globalThis.RubyCaptionsVtt = api; // read by the content script and the popup
export const {parseVtt, activeCues, repeatCues, overlapText} = api;
