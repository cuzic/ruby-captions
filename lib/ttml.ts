// TTML (Prime Video's TTMLv2 and DFXP) to cues: each <p> one cue, <br/> a new line, a ruby container ({tts:ruby} "container"
// with "base" and "text" spans, set on the span or by its style) one {base, rt}.
import {decode, type Cue, type Seg} from './vtt';

const attr = (tag: string, name: string) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];

// clock time (01:02:03.456, 01:02:03:12 in frames) or an offset (12.5s, 1500ms, 90000t ticks, 2m, 1h, 30f)
function seconds(v: string, tickRate: number, frameRate: number) {
  const c = v.match(/^(\d+):(\d+):(\d+(?:\.\d+)?)(?::(\d+))?$/);
  if (c) return Number(c[1]) * 3600 + Number(c[2]) * 60 + Number(c[3]) + Number(c[4] ?? 0) / frameRate;
  const o = v.match(/^(\d+(?:\.\d+)?)(h|ms|m|s|f|t)$/);
  if (!o) return NaN;
  const n = Number(o[1]);
  return o[2] === 'h' ? n * 3600 : o[2] === 'm' ? n * 60 : o[2] === 's' ? n : o[2] === 'ms' ? n / 1000 : o[2] === 'f' ? n / frameRate : n / tickRate;
}

export function parseTtml(xml: string): Cue[] {
  const tt = xml.match(/<tt\b[^>]*>/)?.[0] ?? '';
  const frameRate = Number(attr(tt, 'ttp:frameRate')) || 30, tickRate = Number(attr(tt, 'ttp:tickRate')) || frameRate;
  const roles = new Map<string, string>(); // style id -> its tts:ruby
  for (const s of xml.match(/<style\b[^>]*>/g) ?? []) { const id = attr(s, 'xml:id'), r = attr(s, 'tts:ruby'); if (id && r) roles.set(id, r); }
  const role = (tag: string) => attr(tag, 'tts:ruby') ?? (attr(tag, 'style') ?? '').split(/\s+/).map(id => roles.get(id)).find(Boolean) ?? '';

  const cues: Cue[] = [];
  // shortcut: times only on the <p> (as Prime's are), not inherited from a <div> or <body>; add that if a site times its divs
  for (const [, attrs, body] of xml.matchAll(/<p\b([^>]*?)(?:\/>|>([\s\S]*?)<\/p>)/g)) {
    const start = seconds(attr(attrs!, 'begin') ?? '', tickRate, frameRate);
    const end = attr(attrs!, 'end') !== undefined ? seconds(attr(attrs!, 'end')!, tickRate, frameRate) : start + seconds(attr(attrs!, 'dur') ?? '', tickRate, frameRate);
    if (!body || !(end > start)) continue;
    const lines: Seg[][] = [[]];
    const stack: string[] = [];
    let ruby: {base: string; rt: string} | null = null;
    for (const tok of body.match(/<[^>]*>|[^<]+/g) ?? []) {
      if (tok[0] !== '<') {
        const text = decode(tok.replace(/\s*\n\s*/g, ' '));
        const r = stack.findLast(x => x === 'base' || x === 'text');
        if (ruby && r) ruby[r === 'base' ? 'base' : 'rt'] += text;
        else if (!ruby) lines.at(-1)!.push({text});
      } else if (/^<br\b/.test(tok)) lines.push([]);
      else if (/^<span\b/.test(tok) && !tok.endsWith('/>')) { const r = role(tok); stack.push(r); if (r === 'container') ruby = {base: '', rt: ''}; }
      else if (tok === '</span>' && stack.pop() === 'container' && ruby) {
        lines.at(-1)!.push(ruby.rt ? ruby : {text: ruby.base});
        ruby = null;
      }
    }
    const kept = lines.map(trim).filter(l => l.some(s => s.base || s.text!.trim()));
    if (kept.length) cues.push({start, end, lines: kept});
  }
  return cues.sort((a, b) => a.start - b.start);
}

// spaces at a line's two ends are only the markup's
function trim(line: Seg[]): Seg[] {
  const out = line.map(s => ({...s}));
  const a = out[0], z = out.at(-1);
  if (a?.text !== undefined) a.text = a.text.trimStart();
  if (z?.text !== undefined) z.text = z.text.trimEnd();
  return out.filter(s => s.base || s.text);
}
