// Sets Netflix's own subtitle track to arguments[0] (bcp47, e.g. "ja"), via the player API.
const vp = netflix.appContext.state.playerApp.getAPI().videoPlayer;
const p = vp.getVideoPlayerBySessionId(vp.getAllPlayerSessionIds().find(s => s.includes('watch')) || vp.getAllPlayerSessionIds()[0]);
const list = p.getTimedTextTrackList();
const t = list.find(t => t.bcp47 === arguments[0] && t.trackType !== 'ASSISTIVE') || list.find(t => t.bcp47 === arguments[0]);
if (!t) return list.map(t => t.bcp47 + ':' + t.trackType);
p.setTimedTextTrack(t);
return [t.bcp47, t.displayName, t.trackType];
