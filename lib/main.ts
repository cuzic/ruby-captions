// Runs in the page (MAIN world) at document_start: asks Netflix for WebVTT subtitles
// and hands the subtitle track list to content.ts (Netflix's manifest, Prime Video's playback resources, Disney+'s master playlist). Never changes what the site gets back.
import {FROM_ISO, FROM_MAIN, type GapPost, type TracksPost} from './messages';
import {DISNEY, here, HULU, NETFLIX, PRIME, videoOf} from './sites';
import {hlsTracks} from './hls';
import {nextGap} from './ads';

export const VTT = 'webvtt-lssdh-ios8';

// Netflix's own objects (its manifest JSON, its player API): shapes we do not own, read defensively.
type Untyped = any;
declare const netflix: Untyped;

// fmt: what its urls give (Netflix: WebVTT; Prime Video: TTML; Disney+ and hulu.jp come with their rounds)
export type Fmt = 'vtt' | 'ttml' | 'hls' | 'dash';
type Found = {movieId: string; tracks: TrackSummary[]; span?: number}; // span: the title's seconds without the ads stitched in (Prime)
export interface TrackSummary { id: string; lang: string; label: string; cc: boolean; forced: boolean; none: boolean; fmt: Fmt; urls: string[] }

// Disney+'s player (<disney-web-player>.mediaPlayer): seek(ms), play(), pause(), and the title's time in timeline.info.playheadPositionMs
const dPlayer = (): Untyped => (document.querySelector('disney-web-player') as Untyped)?.mediaPlayer;

// Installs the hooks; called by entrypoints/main.content.ts (tests import only manifestTracks and primeTracks).
export function install() {
  const site = here();
  const post = (found: Found | null) => {
    if (found) window.postMessage({source: FROM_MAIN, type: 'tracks', ...found} satisfies TracksPost, location.origin);
  };
  if (site === NETFLIX) netflixHooks(post);
  if (site === PRIME || site === HULU) {
    const f = window.fetch;
    window.fetch = function (this: unknown, ...args: Parameters<typeof fetch>) {
      const res = f.apply(this, args);
      const url = String(args[0] instanceof Request ? args[0].url : args[0]);
      if (site === PRIME && url.includes('/GetVodPlaybackResources?'))
        res.then(r => r.clone().json()).then(v => post(primeTracks(v, new URL(url, location.href).searchParams.get('titleId'))), e => console.debug('ruby-captions: playback resources', e));
      if (site === HULU && url.includes('/session/open/v1/merchants/'))
        res.then(r => r.clone().json()).then(v => post(huluTracks(v)), e => console.debug('ruby-captions: media', e));
      return res;
    };
  }

  let gap = 0; // Disney+: how far its <video>'s time is ahead of the title's
  if (site === DISNEY) {
    let master = '';
    const seen = (v: Untyped) => {
      const url = disneyMaster(v);
      if (!url || url === master) return;
      master = url; gap = NaN;
      fetch(url, {cache: 'no-store'}).then(r => r.text()).then(t => post({movieId: new URL(url).pathname, tracks: hlsTracks(t, url)}), e => console.debug('ruby-captions: master playlist', e));
    };
    const parse = JSON.parse, json = Response.prototype.json; // its playback answer may come either way
    JSON.parse = function (this: unknown, ...args: Parameters<typeof parse>) { const v = parse.apply(this, args); try { seen(v); } catch { /* not ours */ } return v; };
    Response.prototype.json = function (this: Response) { return json.call(this).then(v => { try { seen(v); } catch { /* not ours */ } return v; }); };
    // its time moves in steps of about 0.27 s: the video's time less it is the gap or more (lib/ads.ts nextGap)
    setInterval(() => {
      const ms = dPlayer()?.timeline?.info?.playheadPositionMs, v = videoOf(site);
      if (!v || typeof ms !== 'number' || !Number.isFinite(ms)) return;
      const g = nextGap(Number.isNaN(gap) ? null : gap, v.currentTime - ms / 1000);
      if (g !== gap) window.postMessage({source: FROM_MAIN, type: 'gap', gap: gap = g} satisfies GapPost, location.origin);
    }, 250);
  }

  // content scripts ask for seeks and play / pause here: Netflix's player API lives in the page; elsewhere the <video> element
  const nfPlayer = () => {
    const vp = netflix.appContext.state.playerApp.getAPI().videoPlayer;
    const ids = vp.getAllPlayerSessionIds();
    return vp.getVideoPlayerBySessionId(ids.find((s: string) => s.includes('watch')) || ids[0]);
  };
  window.addEventListener('message', e => {
    const d = e.data;
    if (e.source !== window || !d || d.source !== FROM_ISO || !['play', 'pause', 'toggle', 'next'].includes(d.type)) return;
    if (d.type === 'next') { // Disney+: the episode its own "next" would play, a full page load
      const id = site === DISNEY && dPlayer()?.getState?.()?.player?.extensions?.upNextLite?.playNext?.contentId;
      if (typeof id === 'string' && /^[0-9a-f-]+$/.test(id)) location.assign(location.pathname.replace(/\/play\/.*/, `/play/${id}`));
      return;
    }
    if (site === DISNEY) {
      const p = dPlayer(), v = videoOf(site);
      if (p && v) d.type === 'play' || d.type === 'toggle' && v.paused ? p.play() : p.pause();
      return;
    }
    try {
      const p = nfPlayer();
      if (d.type === 'play' || d.type === 'toggle' && p.isPaused()) p.play(); else p.pause();
    } catch (err) { // the API not there (yet), or not Netflix: the element itself
      if (site === NETFLIX) console.debug('ruby-captions: play', err);
      const v = document.querySelector('video');
      if (v) d.type === 'play' || d.type === 'toggle' && v.paused ? v.play() : v.pause();
    }
  });
  window.addEventListener('message', e => {
    const d = e.data;
    if (e.source !== window || !d || d.source !== FROM_ISO || d.type !== 'seek' || !(Number.isFinite(d.toMs) || Number.isFinite(d.deltaMs))) return;
    if (site !== NETFLIX) { // setting currentTime breaks Netflix's playback, not the others'
      const v = videoOf(site), p = site === DISNEY && dPlayer();
      if (v && p) p.seek(Math.max(0, Number.isFinite(d.toMs) ? d.toMs - (gap || 0) * 1000 : p.timeline.info.playheadPositionMs + d.deltaMs)); // in the title's time
      else if (v) v.currentTime = Math.max(0, Math.min(v.duration || Infinity, Number.isFinite(d.toMs) ? d.toMs / 1000 : v.currentTime + d.deltaMs / 1000));
      return;
    }
    try {
      const p = nfPlayer();
      const to = Number.isFinite(d.toMs) ? d.toMs : p.getCurrentTime() + d.deltaMs; // toMs: a transcript line; deltaMs: gestures
      p.seek(Math.max(0, Math.min(p.getDuration(), to)));
    } catch (err) { console.debug('ruby-captions: seek', err); }
  });
}

function netflixHooks(post: (found: Found | null) => void) {
  const parse = JSON.parse;
  const stringify = JSON.stringify;

  JSON.stringify = function (this: unknown, value: Untyped, ...rest: Untyped[]) {
    try {
      const profiles = value && value.params && value.params.profiles;
      if (Array.isArray(profiles) && !profiles.includes(VTT)) profiles.push(VTT);
    } catch (e) { console.debug('ruby-captions: stringify hook', e); }
    return stringify.call(this, value, ...(rest as []));
  };

  JSON.parse = function (this: unknown, ...args: Parameters<typeof parse>) {
    const result = parse.apply(this, args);
    try {
      post(manifestTracks(result));
    } catch (e) { console.debug('ruby-captions: parse hook', e); }
    return result;
  };
}

// {movieId, tracks} when a parsed JSON value is a Netflix playback manifest, else null.
export function manifestTracks(value: Untyped): Found | null {
  const m = value && value.result;
  const tracks = m && (m.timedtexttracks || m.textTracks);
  return m && m.movieId && Array.isArray(tracks) ? {movieId: String(m.movieId), tracks: tracks.map(summary)} : null;
}

// {movieId, tracks} from Prime Video's GetVodPlaybackResources answer (its titleId is in the request's URL), else null.
export function primeTracks(value: Untyped, titleId: string | null): Found | null {
  const t = value && value.timedTextUrls && value.timedTextUrls.result;
  if (!t || !titleId) return null;
  const one = (s: Untyped, forced: boolean): TrackSummary => ({
    id: String(s.trackGroupId || ''), lang: String(s.languageCode || ''), label: String(s.displayName || ''),
    cc: /sdh|caption/i.test(`${s.type} ${s.subtype}`), forced, none: false,
    fmt: /vtt/i.test(String(s.format)) ? 'vtt' : 'ttml', // TTMLv2 and DFXP both read as TTML
    urls: typeof s.url === 'string' ? [s.url] : [],
  });
  const list = (k: string) => Array.isArray(t[k]) ? t[k] : [];
  const span = Number(value.vodPlaylistedPlaybackUrls?.result?.playbackUrls?.fullTitleDurationMs) / 1000 || undefined;
  return {movieId: titleId, span, tracks: [...list('subtitleUrls').map((s: Untyped) => one(s, false)), ...list('forcedNarrativeUrls').map((s: Untyped) => one(s, true))]};
}

// hulu.jp's media answer (its player is Streaks'): ref_id is the /watch/ id, the subtitles are its tracks of kind 'subtitles'
export function huluTracks(value: Untyped): Found | null {
  if (!value || typeof value.ref_id !== 'string' || !Array.isArray(value.tracks)) return null;
  const subs = value.tracks.filter((t: Untyped) => t && t.kind === 'subtitles' && typeof t.src === 'string');
  return {movieId: value.ref_id, tracks: subs.map((t: Untyped): TrackSummary => ({
    id: String(t.id || ''), lang: String(t.srclang || ''), label: String(t.label || ''), cc: false, forced: !!t.forced, none: false, fmt: 'vtt', urls: [t.src],
  }))};
}

// The master playlist's URL in Disney+'s playback answer (stream.sources), else null.
export function disneyMaster(value: Untyped): string | null {
  const u = value && value.stream && Array.isArray(value.stream.sources) && value.stream.sources[0]?.complete?.url;
  return typeof u === 'string' ? u : null;
}

function summary(t: Untyped): TrackSummary {
  const d = (t.ttDownloadables || t.downloadables || {})[VTT];
  const urls = !d ? [] : d.urls ? d.urls.map((u: Untyped) => u && u.url) : Object.values(d.downloadUrls || {});
  return {
    id: String(t.new_track_id || t.id || t.trackId || ''),
    lang: String(t.language || t.bcp47 || ''),
    label: String(t.languageDescription || t.displayName || ''),
    cc: t.rawTrackType === 'closedcaptions',
    forced: !!t.isForcedNarrative,
    none: !!t.isNoneTrack,
    fmt: 'vtt',
    urls: urls.filter((u: unknown): u is string => typeof u === 'string'),
  };
}
