import {test} from 'vitest';
import assert from 'node:assert/strict';
import {manifestTracks, VTT} from '../lib/main';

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
