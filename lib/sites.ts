// The streaming sites and where each keeps its player: plain data, read by both worlds (main.ts, content scripts), the popup, wxt.config.ts and the tests.
export interface Site {
  name: string;   // in the popup's notes
  host: string;   // location.hostname
  watch: RegExp;  // a play page's path; group 1, when there is one, is the title's id
  player: string; // the box the overlay goes in and gestures listen on
  canvas: string; // the box around the video that the transcript layouts resize (overlay.ts pinTop), and the site's own subtitles' box if it is apart; the first is the zoomed one
  zoom: string;   // what a pinch zoom transforms (the site may transform the <video> itself)
  cdn: RegExp;    // where its subtitle files are: the only URLs the page may hand the content script
  next?: string;  // its button to the next episode, on a site whose episode list we do not read
  prev?: string;  // and to the previous one
  inPage?: true;  // its player is a box in the page, not the whole screen: the transcript layouts make it the whole screen
  ads?: string;   // in the player, its seekbar whose aria-valuetext is the title's time ("0:29:12"), on a site that stitches its ads into the video (lib/ads.ts)
}

export const NETFLIX: Site = {
  name: 'Netflix', host: 'www.netflix.com', watch: /^\/watch\/(\d+)/,
  player: '[data-uia="player"]', canvas: '[data-uia="video-canvas"]', zoom: '[data-uia="video-canvas"]>div>div',
  cdn: /^https:\/\/[a-z0-9.-]+\.oca\.nflxvideo\.net\//,
};

// Plays over the title's page (/gp/video/detail/ASIN, /dp/ASIN); the title's id comes with its tracks (main.ts)
export const PRIME: Site = {
  name: 'Prime Video', host: 'www.amazon.co.jp', watch: /^\/(?:gp\/video\/detail|(?:[^/]+\/)?dp)\//,
  player: '#dv-web-player', canvas: '.atvwebplayersdk-video-surface', zoom: '.atvwebplayersdk-video-surface>div',
  cdn: /^https:\/\/[a-z0-9.-]+\.pv-cdn\.net\//, next: '.atvwebplayersdk-nexttitle-button',
  ads: 'input[type=range][aria-valuetext]',
};

// Its controls are a layer of their own over the video's (div > disney-web-player-ui): the overlay and gestures go there, and its own
// subtitles (timed-text-override-region), which move with the video. Its <video>'s time is
// not the title's: main.ts posts the gap. The title's id comes with its tracks (the master playlist's URL).
export const DISNEY: Site = {
  name: 'Disney+', host: 'www.disneyplus.com', watch: /^\/(?:[a-z]{2}-[a-z]{2}\/)?play\//,
  player: 'div:has(> disney-web-player-ui)', canvas: 'dwp-player-everywhere, timed-text-override-region', zoom: '.media-element-container',
  cdn: /^https:\/\/[a-z0-9.-]+\.media\.dssott\.com\//,
};

// Plays in the page, not over it (video.js). Its own subtitles (#vtt-overlay), poster and controls are boxes beside the video's, in the player:
// the transcript layouts move them all. Its Japanese subtitle may be images.
export const HULU: Site = {
  name: 'Hulu', host: 'www.hulu.jp', watch: /^\/watch\/(\d+)/,
  player: '.hulu-player', canvas: '.hulu-player > :not([data-ruby-captions])', zoom: '.vjs-tech', inPage: true,
  cdn: /^https:\/\/s3\.happyon\.jp\/uploads\//, next: 'button[name=playNextBtn]:not([class*=disabled])', prev: 'button[name=playBackBtn]:not([class*=disabled])', // disabled: a class
};

export const SITES = [NETFLIX, PRIME, DISNEY, HULU];
export const MATCHES = SITES.map(s => `https://${s.host}/*`);
// The site of this page; Netflix outside one (the tests, the web page).
export const here = (): Site => SITES.find(s => s.host === globalThis.location?.hostname) ?? NETFLIX;
// The title's id in a play page's path (Netflix), '' on a play page whose id comes with its tracks, null elsewhere.
export const titleIn = (site: Site, path: string) => { const m = path.match(site.watch); return m ? m[1] ?? '' : null; };
// The site's playing <video>: Disney+ keeps an empty one beside it, and its <video> is outside its player box.
export const videoOf = (site: Site) => document.querySelector<HTMLVideoElement>(`${site.player} video[src]`) ?? document.querySelector<HTMLVideoElement>(`${site.player} video`)
  ?? document.querySelector<HTMLVideoElement>('video[src]') ?? document.querySelector('video');
