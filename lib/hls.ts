// HLS subtitles (Disney+): the master playlist's subtitle renditions, and a rendition's WebVTT segments read as one subtitle.
import type {TrackSummary} from './main';
import {parseVtt, type Cue} from './vtt';

const attrs = (line: string) => Object.fromEntries([...line.matchAll(/([A-Z0-9-]+)=("[^"]*"|[^,]*)/g)].map(m => [m[1]!, m[2]!.replace(/^"|"$/g, '')]));

// The tracks of a master playlist (url: where it came from, for its relative URIs)
export function hlsTracks(master: string, url: string): TrackSummary[] {
  return master.split(/\r?\n/).filter(l => l.startsWith('#EXT-X-MEDIA:') && /TYPE=SUBTITLES/.test(l)).map(attrs).filter(a => a.URI).map(a => ({
    id: a.NAME ?? '', lang: a.LANGUAGE ?? '', label: a.NAME ?? '',
    cc: /\[CC\]/.test(a.NAME ?? '') || /describes-music-and-sound/.test(a.CHARACTERISTICS ?? ''),
    forced: a.FORCED === 'YES' || (a.NAME ?? '').includes('--forced--'), none: false, fmt: 'hls',
    urls: [new URL(a.URI!, url).href],
  }));
}

// The segment URLs of a rendition's playlist. The one after each discontinuity is something else stitched in (Disney+: a dub card
// timed from 0 after the title's own), as asbplayer reads it.
export function hlsSegments(media: string, url: string): string[] {
  const out: string[] = [];
  let skip = false;
  for (const l of media.split(/\r?\n/).map(s => s.trim())) {
    if (l === '#EXT-X-DISCONTINUITY') skip = true;
    else if (l && !l.startsWith('#')) { if (!skip) out.push(new URL(l, url).href); skip = false; }
  }
  return out;
}

// The segments' cues as one subtitle: a cue across a segment's end comes in both
export function joinCues(parts: string[]): Cue[] {
  const seen = new Set<string>();
  return parts.flatMap(parseVtt).filter(c => { const k = `${c.start} ${c.end} ${JSON.stringify(c.lines)}`; return !seen.has(k) && !!seen.add(k); })
    .sort((a, b) => a.start - b.start);
}
