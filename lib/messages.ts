// Every message between the extension's parts, in one place.
//   popup -> content script (chrome.tabs.sendMessage): TracksRequest, answered with TracksReply
//   content script -> background (chrome.runtime.sendMessage): SayaRequest, relayed to the Saya bridge
//   page (main.ts) <-> content script (window.postMessage, so each carries its sender as `source`): TracksPost, SeekPost
import type {TrackSummary} from './main';

export const TRACKS = 'ruby-captions:tracks', SAYA = 'ruby-captions:saya';
export type TracksRequest = {type: typeof TRACKS};
export interface TracksReply { movieId: string | null; tracks: {lang: string; cc: boolean; label: string}[]; failed: boolean }

export const SAYA_OPS = ['saya.hello', 'display.brightness', 'audio.volume', 'display.keepOn'] as const;
export type SayaRequest = {type: typeof SAYA; op: (typeof SAYA_OPS)[number]; args?: object};
export type SayaReply = {ok: boolean; result?: unknown; error?: string};

export const FROM_MAIN = 'ruby-captions-main', FROM_ISO = 'ruby-captions-iso';
export type TracksPost = {source: typeof FROM_MAIN; type: 'tracks'; movieId: string; tracks: TrackSummary[]};
// toMs: a line under the video was picked; deltaMs: a gesture
export type SeekPost = {source: typeof FROM_ISO; type: 'seek'} & ({toMs: number} | {deltaMs: number});
export type PlayPost = {source: typeof FROM_ISO; type: 'play' | 'pause' | 'toggle'};
