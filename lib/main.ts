// Runs in the page (MAIN world) at document_start: asks Netflix for WebVTT subtitles
// and hands the subtitle track list to content.ts. Never changes what Netflix gets back.
import {FROM_ISO, FROM_MAIN, type TracksPost} from './messages';

export const VTT = 'webvtt-lssdh-ios8';

// Netflix's own objects (its manifest JSON, its player API): shapes we do not own, read defensively.
type Untyped = any;
declare const netflix: Untyped;

// fmt: what its urls give (Netflix: always WebVTT; the other sites' formats come with their rounds)
export type Fmt = 'vtt' | 'ttml' | 'hls' | 'dash';
export interface TrackSummary { id: string; lang: string; label: string; cc: boolean; forced: boolean; none: boolean; fmt: Fmt; urls: string[] }

// Installs the hooks; called by entrypoints/main.content.ts (tests import only manifestTracks).
export function install() {
  const parse = JSON.parse;
  const stringify = JSON.stringify;

  JSON.stringify = function (this: unknown, value: Untyped, ...rest: Untyped[]) {
    try {
      const profiles = value && value.params && value.params.profiles;
      if (Array.isArray(profiles) && !profiles.includes(VTT)) profiles.push(VTT);
    } catch (e) { console.debug('ruby-captions: stringify hook', e); }
    return stringify.call(this, value, ...(rest as []));
  };

  // content scripts ask for seeks and play / pause here: Netflix's player API lives in the page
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
    } catch (err) { // the API not there (yet): the element itself
      console.debug('ruby-captions: play', err);
      const v = document.querySelector('video');
      if (v) d.type === 'play' || d.type === 'toggle' && v.paused ? v.play() : v.pause();
    }
  });
  window.addEventListener('message', e => {
    const d = e.data;
    if (e.source !== window || !d || d.source !== FROM_ISO || d.type !== 'seek' || !(Number.isFinite(d.deltaMs) || Number.isFinite(d.toMs))) return;
    try {
      const p = nfPlayer();
      const to = Number.isFinite(d.toMs) ? d.toMs : p.getCurrentTime() + d.deltaMs; // toMs: a transcript line; deltaMs: gestures
      p.seek(Math.max(0, Math.min(p.getDuration(), to)));
    } catch (err) { console.debug('ruby-captions: seek', err); }
  });

  JSON.parse = function (this: unknown, ...args: Parameters<typeof parse>) {
    const result = parse.apply(this, args);
    try {
      const found = manifestTracks(result);
      if (found) window.postMessage({source: FROM_MAIN, type: 'tracks', ...found} satisfies TracksPost, location.origin);
    } catch (e) { console.debug('ruby-captions: parse hook', e); }
    return result;
  };
}

// {movieId, tracks} when a parsed JSON value is a Netflix playback manifest, else null.
export function manifestTracks(value: Untyped): {movieId: string; tracks: TrackSummary[]} | null {
  const m = value && value.result;
  const tracks = m && (m.timedtexttracks || m.textTracks);
  return m && m.movieId && Array.isArray(tracks) ? {movieId: String(m.movieId), tracks: tracks.map(summary)} : null;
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
