// Runs in the page (MAIN world) at document_start: asks Netflix for WebVTT subtitles
// and hands the subtitle track list to content.ts (Netflix's manifest, Prime Video's playback resources). Never changes what the site gets back.
import {FROM_ISO, FROM_MAIN, type TracksPost} from './messages';
import {here, NETFLIX, PRIME} from './sites';

export const VTT = 'webvtt-lssdh-ios8';

// Netflix's own objects (its manifest JSON, its player API): shapes we do not own, read defensively.
type Untyped = any;
declare const netflix: Untyped;

// fmt: what its urls give (Netflix: WebVTT; Prime Video: TTML; Disney+ and hulu.jp come with their rounds)
export type Fmt = 'vtt' | 'ttml' | 'hls' | 'dash';
type Found = {movieId: string; tracks: TrackSummary[]; span?: number}; // span: the title's seconds without the ads stitched in (Prime)
export interface TrackSummary { id: string; lang: string; label: string; cc: boolean; forced: boolean; none: boolean; fmt: Fmt; urls: string[] }

// Installs the hooks; called by entrypoints/main.content.ts (tests import only manifestTracks and primeTracks).
export function install() {
  const site = here();
  const post = (found: Found | null) => {
    if (found) window.postMessage({source: FROM_MAIN, type: 'tracks', ...found} satisfies TracksPost, location.origin);
  };
  if (site === NETFLIX) netflixHooks(post);
  if (site === PRIME) {
    const f = window.fetch;
    window.fetch = function (this: unknown, ...args: Parameters<typeof fetch>) {
      const res = f.apply(this, args);
      const url = String(args[0] instanceof Request ? args[0].url : args[0]);
      if (url.includes('/GetVodPlaybackResources?'))
        res.then(r => r.clone().json()).then(v => post(primeTracks(v, new URL(url, location.href).searchParams.get('titleId'))), e => console.debug('ruby-captions: playback resources', e));
      return res;
    };
  }

  // content scripts ask for seeks and play / pause here: Netflix's player API lives in the page; elsewhere the <video> element
  const nfPlayer = () => {
    const vp = netflix.appContext.state.playerApp.getAPI().videoPlayer;
    const ids = vp.getAllPlayerSessionIds();
    return vp.getVideoPlayerBySessionId(ids.find((s: string) => s.includes('watch')) || ids[0]);
  };
  window.addEventListener('message', e => {
    const d = e.data;
    if (e.source !== window || !d || d.source !== FROM_ISO || !['play', 'pause', 'toggle'].includes(d.type)) return;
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
      const v = document.querySelector<HTMLVideoElement>(`${site.player} video`) ?? document.querySelector('video');
      if (v) v.currentTime = Math.max(0, Math.min(v.duration || Infinity, Number.isFinite(d.toMs) ? d.toMs / 1000 : v.currentTime + d.deltaMs / 1000));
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
