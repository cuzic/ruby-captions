// Posts a fake track list for the current movie (one unreachable CDN URL, plus junk) to test failure handling.
const id = location.pathname.split('/')[2];
window.postMessage({source: 'ruby-captions-main', type: 'tracks', movieId: id, tracks: [
  {lang: 'ja', label: 'Japanese', cc: false, forced: false, none: false, urls: ['https://nonexistent-test.oca.nflxvideo.net/x', 'http://evil.example/x']},
  {lang: 'ko', label: 'Korean', cc: false, forced: false, none: false, urls: ['https://evil.example/x']}, 'junk', null]}, location.origin);
return id;
