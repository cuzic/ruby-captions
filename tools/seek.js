const vp = netflix.appContext.state.playerApp.getAPI().videoPlayer;
const id = vp.getAllPlayerSessionIds().find(s => s.includes('watch')) || vp.getAllPlayerSessionIds()[0];
vp.getVideoPlayerBySessionId(id).seek(Number(arguments[0]));
return id;
