// Language packs: dictionaries downloaded when a feature is turned on (lib/packs/install.ts, in the service worker) or built into the extension
// (RC_BUNDLE_PACKS=ko-hanja pnpm build, wxt.config.ts). Kept in chrome.storage.local, which a content script reads itself:
//   pack:<id>:<file>  the file, base64
//   packs             Record<id, PackState>; a pack is there when its state is ready with the catalog's rev (none: not installed)
import {PACKS} from './catalog.ts';

export interface PackFile {name: string; bytes: number; sha256: string}
// rev: the first 12 hex of the SHA-256 of the files' names and hashes (tools/pack.ts); dir: where the files are in the repository and its tag
export interface PackDef {id: string; rev: string; dir: string; files: PackFile[]; license: string}
export type PackState =
  | {status: 'downloading'; done: number; total: number; at: number} // at: when it was last written; an old one was cut off (the worker was stopped)
  | {status: 'ready'; rev: string}
  | {status: 'error'; reason: 'network' | 'integrity' | 'storage' | 'stopped'}; // stopped: only as stateOf shows a downloading one left behind
export type PackStates = Record<string, PackState>;

export const STALL_MS = 60_000; // progress is written every 250 ms while bytes come
/** The state to show and act on: a download with no progress for STALL_MS has failed (its worker was stopped) and can be tried again. */
export const stateOf = (st: PackState | undefined, now = Date.now()): PackState | undefined =>
  st?.status === 'downloading' && now - st.at > STALL_MS ? {status: 'error', reason: 'stopped'} : st;
/** Whether the pack can be read now (built in, or ready in the catalog's rev). */
export function isReady(id: string, packs: PackStates | undefined) { const st = packs?.[id]; return bundled(id) || st?.status === 'ready' && st.rev === PACKS[id]?.rev; }

export const fileKey = (id: string, file: string) => `pack:${id}:${file}`;

declare const __RC_BUNDLE_PACKS__: string | undefined; // the packs built in, comma separated (wxt.config.ts)
/** Whether the extension was built with the pack in it. */
export const bundled = (id: string) => (typeof __RC_BUNDLE_PACKS__ === 'string' ? __RC_BUNDLE_PACKS__ : '').split(',').includes(id);

export function toB64(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}
export const fromB64 = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));

/** A file of a pack: from the extension when it was built in, else from chrome.storage.local (fails when the pack is not ready). */
export async function read(id: string, file: string): Promise<Uint8Array> {
  if (bundled(id)) return new Uint8Array(await (await fetch(chrome.runtime.getURL(`packs/${id}/${file}`))).arrayBuffer());
  const key = fileKey(id, file), got = await chrome.storage.local.get(['packs', key]);
  if (!isReady(id, got.packs as PackStates | undefined) || typeof got[key] !== 'string') throw new Error(`pack ${id} is not installed`);
  return fromB64(got[key]);
}

