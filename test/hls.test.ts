import {test} from 'vitest';
import assert from 'node:assert/strict';
import {hlsSegments, hlsTracks, joinCues} from '../lib/hls';
import {disneyMaster} from '../lib/main';
import {cleanTracks} from '../lib/source';
import {nextGap} from '../lib/ads';

// As in Disney+'s answers (www.disneyplus.com, 2026-12-31); ids, tokens and most renditions left out.
const BASE = 'https://vod-ftc-ap-north-1.media.dssott.com/dvt3=exp=1~hmac=x/ps01/disney/m1/';
const MASTER = `#EXTM3U
#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="aac-128k",NAME="Japanese",LANGUAGE="ja",AUTOSELECT=YES,CHANNELS="2",URI="r/composite_128k_ja.m3u8"
#EXT-X-MEDIA:TYPE=SUBTITLES,GROUP-ID="sub-main",NAME="English [CC]",LANGUAGE="en",AUTOSELECT=YES,FORCED=NO,CHARACTERISTICS="public.accessibility.transcribes-spoken-dialog,public.accessibility.describes-music-and-sound",URI="r/composite_en_SDH.m3u8"
#EXT-X-MEDIA:TYPE=SUBTITLES,GROUP-ID="sub-main",NAME="ja--forced--",LANGUAGE="ja",AUTOSELECT=YES,FORCED=YES,URI="r/composite_ja_FORCED.m3u8"
#EXT-X-MEDIA:TYPE=SUBTITLES,GROUP-ID="sub-main",NAME="Japanese",LANGUAGE="ja",AUTOSELECT=YES,FORCED=NO,CHARACTERISTICS="public.accessibility.transcribes-spoken-dialog",URI="r/composite_ja_NORMAL.m3u8"
`;

test('a master playlist: its subtitle renditions as tracks', () => {
  const t = hlsTracks(MASTER, BASE + 'master.m3u8');
  assert.deepEqual(t.map(x => [x.lang, x.label, x.cc, x.forced, x.fmt]), [['en', 'English [CC]', true, false, 'hls'], ['ja', 'ja--forced--', false, true, 'hls'], ['ja', 'Japanese', false, false, 'hls']]);
  assert.deepEqual(t[2]!.urls, [BASE + 'r/composite_ja_NORMAL.m3u8']);
  assert.deepEqual(cleanTracks(t)[2]!.urls, t[2]!.urls); // on Disney+'s CDN
});

test('a rendition playlist: the title\'s segments, not the dub cards after a discontinuity', () => {
  const media = `#EXTM3U
#EXT-X-TARGETDURATION:300
#EXT-X-DS-MARKER:ID="INT-BEG"
#EXTINF:274.818,
e7/87cc-MAIN/06/SUBTITLE_1_WEBVTT/6c/pts_0.vtt
#EXTINF:274.272,
e7/87cc-MAIN/06/SUBTITLE_1_WEBVTT/6c/pts_274818.vtt
#EXT-X-DS-MARKER:ID="INT-END"
#EXT-X-DISCONTINUITY
#EXTINF:5.005,
e5/980c-DUB_CARD/06/SUBTITLE_1_WEBVTT/24/pts_0.vtt
#EXT-X-DISCONTINUITY
#EXTINF:9.009,
41/031b-DUB_CARD/06/SUBTITLE_1_WEBVTT/c0/pts_0.vtt
#EXT-X-ENDLIST
`;
  const r = BASE + 'r/';
  assert.deepEqual(hlsSegments(media, r + 'composite_ja_NORMAL.m3u8'), [r + 'e7/87cc-MAIN/06/SUBTITLE_1_WEBVTT/6c/pts_0.vtt', r + 'e7/87cc-MAIN/06/SUBTITLE_1_WEBVTT/6c/pts_274818.vtt']);
});

test('segments joined: in the title\'s time, a cue in two segments once', () => {
  const head = 'WEBVTT\n\nSTYLE\n::cue() {\n  font-family: Arial;\n}\n\n';
  const cues = joinCues([
    head + '00:00:06.675 --> 00:00:08.302 line:5%,start\n気をつけて　ホーマー\n\n00:04:34.000 --> 00:04:36.570 line:95%,end\nあらそう\n',
    head + '00:04:34.000 --> 00:04:36.570 line:95%,end\nあらそう\n\n00:04:40.000 --> 00:04:41.000\nまた\n',
  ]);
  assert.deepEqual(cues.map(c => [c.start, c.lines[0]![0]!.text]), [[6.675, '気をつけて　ホーマー'], [274, 'あらそう'], [280, 'また']]);
});

test('the master playlist in Disney+\'s playback answer', () => {
  assert.equal(disneyMaster({stream: {sources: [{priority: 1, complete: {url: BASE + 'master.m3u8'}}]}}), BASE + 'master.m3u8');
  for (const v of [null, {}, {stream: {}}, {stream: {sources: []}}, {stream: {sources: [{complete: {}}]}}]) assert.equal(disneyMaster(v), null);
});

// Disney+'s player time steps every ~0.27 s behind its <video>'s, as seen: 20.118, 20.214, 20.046, ... 20.001; then a seek
test('the gap from a late clock: the smallest, until one over a second larger', () => {
  let g: number | null = null;
  for (const x of [20.118, 20.214, 20.046, 20.143, 20.001, 20.097]) g = nextGap(g, x);
  assert.equal(g, 20.001);
  assert.equal(nextGap(g, 25.3), 25.3);
  assert.equal(nextGap(g, 12), 12);
});
