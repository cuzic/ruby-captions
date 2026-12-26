// Runs in the page (MAIN world) at document_start: asks Netflix for WebVTT subtitles
// and hands the subtitle track list to content.js. Never changes what Netflix gets back.
(() => {
  const VTT = 'webvtt-lssdh-ios8';
  const parse = JSON.parse;
  const stringify = JSON.stringify;

  JSON.stringify = function (value, ...rest) {
    try {
      const profiles = value && value.params && value.params.profiles;
      if (Array.isArray(profiles) && !profiles.includes(VTT)) profiles.push(VTT);
    } catch (e) { console.debug('caption-gear: stringify hook', e); }
    return stringify.call(this, value, ...rest);
  };

  JSON.parse = function (...args) {
    const result = parse.apply(this, args);
    try {
      const m = result && result.result;
      const tracks = m && (m.timedtexttracks || m.textTracks);
      if (m && m.movieId && Array.isArray(tracks)) {
        window.postMessage({source: 'caption-gear-main', type: 'tracks', movieId: String(m.movieId), tracks: tracks.map(summary)}, location.origin);
      }
    } catch (e) { console.debug('caption-gear: parse hook', e); }
    return result;
  };

  function summary(t) {
    const d = (t.ttDownloadables || t.downloadables || {})[VTT];
    const urls = d ? (d.urls || []).map(u => u.url) : Object.values((d && d.downloadUrls) || {});
    return {
      id: String(t.new_track_id || t.id || t.trackId || ''),
      lang: String(t.language || t.bcp47 || ''),
      label: String(t.languageDescription || t.displayName || ''),
      cc: t.rawTrackType === 'closedcaptions',
      forced: !!t.isForcedNarrative,
      none: !!t.isNoneTrack,
      urls: urls.filter(u => typeof u === 'string'),
    };
  }
})();
