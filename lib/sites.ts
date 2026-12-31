// The streaming sites and where each keeps its player: plain data, read by both worlds (main.ts, content scripts), the popup, wxt.config.ts and the tests.
export interface Site {
  name: string;   // in the popup's notes
  host: string;   // location.hostname
  watch: RegExp;  // a play page's path; group 1, when there is one, is the title's id
  player: string; // the box the overlay goes in and gestures listen on
  canvas: string; // the box around the video that the transcript layouts resize (overlay.ts pinTop)
  zoom: string;   // what a pinch zoom transforms (the site may transform the <video> itself)
  cdn: RegExp;    // where its subtitle files are: the only URLs the page may hand the content script
}

export const NETFLIX: Site = {
  name: 'Netflix', host: 'www.netflix.com', watch: /^\/watch\/(\d+)/,
  player: '[data-uia="player"]', canvas: '[data-uia="video-canvas"]', zoom: '[data-uia="video-canvas"]>div>div',
  cdn: /^https:\/\/[a-z0-9.-]+\.oca\.nflxvideo\.net\//,
};

export const SITES = [NETFLIX];
export const MATCHES = SITES.map(s => `https://${s.host}/*`);
// The site of this page; Netflix outside one (the tests, the web page).
export const here = (): Site => SITES.find(s => s.host === globalThis.location?.hostname) ?? NETFLIX;
// The title's id in a play page's path (Netflix), '' on a play page whose id comes with its tracks, null elsewhere.
export const titleIn = (site: Site, path: string) => { const m = path.match(site.watch); return m ? m[1] ?? '' : null; };
