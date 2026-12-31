// Every message between the extension's parts, in one place.
//   popup -> content script (chrome.tabs.sendMessage): TracksRequest, answered with TracksReply
//   content script -> background (chrome.runtime.sendMessage): SayaRequest, relayed to the Saya bridge
//   popup or content script -> background (chrome.runtime.sendMessage): PackRequest, answered with the PackState it ends in
//     (install: download and store a language pack, lib/packs/install.ts; the progress is in chrome.storage.local's packs)
//   page (main.ts) <-> content script (window.postMessage, so each carries its sender as `source`): TracksPost, SeekPost
import type {TrackSummary} from './main';
import type {PackState} from './packs/store';

export const TRACKS = 'ruby-captions:tracks', SAYA = 'ruby-captions:saya', PACK = 'ruby-captions:pack';
export type TracksRequest = {type: typeof TRACKS};
// listed: the page's track list came (an empty one: the title has no subtitle files, as hulu.jp's with subtitles burnt into the picture)
export interface TracksReply { movieId: string | null; tracks: {lang: string; cc: boolean; label: string}[]; failed: boolean; listed: boolean }

export const SAYA_OPS = ['saya.hello', 'display.brightness', 'audio.volume', 'display.keepOn'] as const;
export type SayaRequest = {type: typeof SAYA; op: (typeof SAYA_OPS)[number]; args?: object};
export type SayaReply = {ok: boolean; result?: unknown; error?: string};

export type PackRequest = {type: typeof PACK; op: 'install' | 'remove'; id: string};
export type PackReply = PackState | undefined; // remove: undefined

export const FROM_MAIN = 'ruby-captions-main', FROM_ISO = 'ruby-captions-iso';
export type TracksPost = {source: typeof FROM_MAIN; type: 'tracks'; movieId: string; tracks: TrackSummary[]; span?: number};
// Disney+: its <video>'s time less the title's, in seconds
export type GapPost = {source: typeof FROM_MAIN; type: 'gap'; gap: number};
// toMs: a line under the video was picked; deltaMs: a gesture
export type SeekPost = {source: typeof FROM_ISO; type: 'seek'} & ({toMs: number} | {deltaMs: number});
export type PlayPost = {source: typeof FROM_ISO; type: 'play' | 'pause' | 'toggle' | 'next'}; // next: Disney+'s next episode, which its player knows
