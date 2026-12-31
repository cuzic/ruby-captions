import {test} from 'vitest';
import assert from 'node:assert/strict';
import {huluTracks, manifestTracks, primeTracks, VTT} from '../lib/main';
import {cleanTracks} from '../lib/source';

// Field names as in a real manifest (2026-12-26); ids and URLs replaced.
const track = (over = {}) => ({
  new_track_id: 'T:1:0;1;ja;0;0;0;', language: 'ja', languageDescription: 'Japanese', rawTrackType: 'subtitles',
  isForcedNarrative: false, isNoneTrack: false, hydrated: true,
  ttDownloadables: {[VTT]: {urls: [{cdn_id: 1, url: 'https://ipv4-c001-xxx001-ix.1.oca.nflxvideo.net/?o=1'}]}},
  ...over,
});

test('reads tracks from a manifest', () => {
  const m = manifestTracks({version: 2, result: {movieId: 80000001, timedtexttracks: [
    track(),
    track({language: 'en', languageDescription: 'English', rawTrackType: 'closedcaptions'}),
    track({language: 'ja', isForcedNarrative: true}),
    track({language: null, isNoneTrack: true, ttDownloadables: {}}),
    track({language: 'ko', hydrated: false, ttDownloadables: undefined}),
  ]}});
  assert.equal(m!.movieId, '80000001');
  assert.deepEqual(m!.tracks[0], {id: 'T:1:0;1;ja;0;0;0;', lang: 'ja', label: 'Japanese', cc: false, forced: false, none: false, fmt: 'vtt',
    urls: ['https://ipv4-c001-xxx001-ix.1.oca.nflxvideo.net/?o=1']});
  assert.equal(m!.tracks[1]!.cc, true);
  assert.equal(m!.tracks[2]!.forced, true);
  assert.deepEqual([m!.tracks[3]!.none, m!.tracks[3]!.urls], [true, []]);
  assert.deepEqual(m!.tracks[4]!.urls, []);
});

test('older downloadUrls form and textTracks key', () => {
  const m = manifestTracks({result: {movieId: '1', textTracks: [
    track({ttDownloadables: undefined, downloadables: {[VTT]: {downloadUrls: {a: 'https://a.oca.nflxvideo.net/x'}}}}),
  ]}});
  assert.deepEqual(m!.tracks[0]!.urls, ['https://a.oca.nflxvideo.net/x']);
});

test('other JSON is ignored', () => {
  for (const v of [null, 1, 'x', [], {result: {}}, {result: {movieId: 1}}, {result: {movieId: 1, timedtexttracks: {}}}]) {
    assert.equal(manifestTracks(v), null);
  }
});

// Field names as in a real GetVodPlaybackResources answer (amazon.co.jp, 2026-12-31); ids and URLs replaced.
test('reads tracks from Prime Video playback resources', () => {
  const sub = (over = {}) => ({displayName: '日本語', format: 'TTMLv2', languageCode: 'ja-jp', subtype: 'Dialog', trackGroupId: 'g1', type: 'Subtitle',
    url: 'https://cf-timedtext.aux.pv-cdn.net/0000/aaaa/x.ttml2', ...over});
  const m = primeTracks({timedTextUrls: {result: {
    subtitleUrls: [sub(), sub({displayName: 'English [CC]', languageCode: 'en-us', type: 'Sdh', format: 'DFXP'})],
    forcedNarrativeUrls: [sub({type: 'ForcedNarrative'})],
  }}, playbackData: {}}, 'amzn1.dv.gti.0000');
  assert.equal(m!.movieId, 'amzn1.dv.gti.0000');
  assert.deepEqual(m!.tracks[0], {id: 'g1', lang: 'ja-jp', label: '日本語', cc: false, forced: false, none: false, fmt: 'ttml',
    urls: ['https://cf-timedtext.aux.pv-cdn.net/0000/aaaa/x.ttml2']});
  assert.equal(m!.span, undefined);
  assert.deepEqual([m!.tracks[1]!.cc, m!.tracks[1]!.fmt, m!.tracks[2]!.forced], [true, 'ttml', true]);
  assert.equal(primeTracks({timedTextUrls: {result: {}}}, null), null); // no titleId: nothing to file it under
  assert.equal(primeTracks({playbackData: {}}, 'amzn1.dv.gti.0000'), null);
  assert.deepEqual(cleanTracks(m!.tracks)[0]!.urls, m!.tracks[0]!.urls); // its CDN is one the content script takes
});

test("Prime: the title's length without its ads", () => {
  const m = primeTracks({timedTextUrls: {result: {subtitleUrls: []}}, vodPlaylistedPlaybackUrls: {result: {playbackUrls: {fullTitleDurationMs: 6452000}}}}, 'amzn1.dv.gti.0000');
  assert.equal(m!.span, 6452);
});

// Field names as in a real hulu.jp media answer (www.hulu.jp/api/v2/session/open/v1/merchants/hulu/medias/…, 2026-12-31); ids and URLs replaced.
test('reads tracks from a hulu.jp media answer', () => {
  const m = huluTracks({ref_id: '100276459', name: '100276459:第7回', tracks: [
    {kind: 'thumbnails', label: 'thumbnail_tile0', src: 'https://tracks.streaks.jp/hulu/0000/track/1111/thumbnail.vtt', type: 'text/vtt'},
    {id: 'e1', kind: 'subtitles', label: '英語', srclang: 'en', forced: false, src: 'https://s3.happyon.jp/uploads/aaaa.vtt?ts=1', type: 'text/vtt'},
    {id: 'j1', kind: 'subtitles', label: '日本語', srclang: 'ja', forced: false, src: 'https://s3.happyon.jp/uploads/standard/bbbb.vtt?ts=1', type: 'text/vtt'},
  ]});
  assert.equal(m!.movieId, '100276459');
  assert.deepEqual(m!.tracks[0], {id: 'e1', lang: 'en', label: '英語', cc: false, forced: false, none: false, fmt: 'vtt', urls: ['https://s3.happyon.jp/uploads/aaaa.vtt?ts=1']});
  assert.deepEqual(m!.tracks.map(t => t.lang), ['en', 'ja']); // not the thumbnails
  assert.equal(huluTracks({ref_id: 100276459, tracks: []}), null);
  assert.equal(huluTracks({is_available: true}), null);
  assert.equal(cleanTracks(m!.tracks).length, 2); // its CDN is one the content script takes
});
