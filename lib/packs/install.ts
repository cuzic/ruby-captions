// Installing a language pack (lib/packs/store.ts), in the service worker: each file from jsDelivr, else from raw.githubusercontent.com,
// at the tag pack-<id>-<rev>; both send Access-Control-Allow-Origin: *, so no host permission is asked. A file whose size or SHA-256 is not
// the catalog's is refused. Only when every file is in hand is the old state taken away, then the files written and the state last, so a
// reader never takes a half-written pack; keys of files the catalog no longer has are removed after that.
import {PACKS} from './catalog.ts';
import {bundled, fileKey, toB64, type PackDef, type PackState, type PackStates} from './store.ts';

// chrome.storage.local, or a stand-in in the tests
export interface Area {
  get(keys: string | string[] | null): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove(keys: string | string[]): Promise<void>;
}
export interface Deps {area: Area; fetch: typeof fetch; now?: () => number}

const REPO = 'cuzic/ruby-captions';
export const bases = (p: PackDef) => [`https://cdn.jsdelivr.net/gh/${REPO}@pack-${p.id}-${p.rev}/${p.dir}`, `https://raw.githubusercontent.com/${REPO}/pack-${p.id}-${p.rev}/${p.dir}`];

async function setState(area: Area, id: string, st: PackState | undefined) {
  const packs = {...((await area.get('packs')).packs as PackStates | undefined)};
  if (st) packs[id] = st; else delete packs[id];
  await area.set({packs});
}

const hex = (b: ArrayBuffer) => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('');

class Integrity extends Error {}

const running = new Map<string, Promise<PackState>>();
/** Downloads, checks and stores the pack (once at a time; nothing to download when it is built in or already there); the state it ends in. */
export function install(id: string, d: Deps): Promise<PackState> {
  let p = running.get(id);
  if (!p) running.set(id, p = run(id, d).finally(() => running.delete(id)));
  return p;
}

async function run(id: string, {area, fetch, now = Date.now}: Deps): Promise<PackState> {
  const def = PACKS[id];
  if (!def) throw new Error(`no pack ${id}`);
  const ready: PackState = {status: 'ready', rev: def.rev};
  if (bundled(id)) { await setState(area, id, ready); return ready; }
  const old = ((await area.get('packs')).packs as PackStates | undefined)?.[id];
  if (old?.status === 'ready' && old.rev === def.rev) return old;

  const total = def.files.reduce((n, f) => n + f.bytes, 0);
  let done = 0, shown = 0;
  const at = now(), progress = (n: number) => setState(area, id, {status: 'downloading', done: n, total, at});
  await progress(0);
  const got: Record<string, string> = {};
  let integrity = false;
  for (const f of def.files) {
    let b: Uint8Array | undefined;
    for (const base of bases(def)) {
      try {
        const res = await fetch(base + f.name);
        if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
        const parts: Uint8Array[] = [], r = res.body.getReader();
        let n = 0;
        for (let c; !(c = await r.read()).done;) {
          parts.push(c.value); n += c.value.length;
          if (n > f.bytes) throw new Integrity();
          if (now() - shown > 250) { shown = now(); await progress(done + n); }
        }
        const all = new Uint8Array(n);
        parts.reduce((o, c) => (all.set(c, o), o + c.length), 0);
        if (n !== f.bytes || hex(await crypto.subtle.digest('SHA-256', all)) !== f.sha256) throw new Integrity();
        b = all;
        break;
      } catch (e) { if (e instanceof Integrity) integrity = true; } // the next base
    }
    if (!b) { const st: PackState = {status: 'error', reason: integrity ? 'integrity' : 'network'}; await setState(area, id, st); return st; }
    got[fileKey(id, f.name)] = toB64(b);
    done += f.bytes;
  }
  try {
    await setState(area, id, undefined); // whatever was stored under these keys is no longer a pack until the state says so
    await area.set(got);
    await setState(area, id, ready);
  } catch {
    const st: PackState = {status: 'error', reason: 'storage'};
    await setState(area, id, st).catch(() => {});
    return st;
  }
  await prune(area);
  return ready;
}

/** Removes the files and states of packs and files the catalog does not have. */
export async function prune(area: Area) {
  const all = await area.get(null), keep = new Set(Object.values(PACKS).flatMap(p => p.files.map(f => fileKey(p.id, f.name))));
  const gone = Object.keys(all).filter(k => k.startsWith('pack:') && !keep.has(k));
  if (gone.length) await area.remove(gone);
  const packs = all.packs as PackStates | undefined;
  if (packs && Object.keys(packs).some(id => !PACKS[id])) await area.set({packs: Object.fromEntries(Object.entries(packs).filter(([id]) => PACKS[id]))});
}

/** Removes a pack (turning the feature off keeps it; this is its own action). */
export async function remove(id: string, area: Area) {
  const all = await area.get(null);
  await area.remove(Object.keys(all).filter(k => k.startsWith(`pack:${id}:`)));
  await setState(area, id, undefined);
}

/** When the extension was updated or the browser started: fetches again, without asking, each pack that was installed (or being installed)
 *  in another rev or was cut off, and drops the packs the catalog no longer has. A failed one waits for its retry. */
export async function refresh(d: Deps) {
  const packs = ((await d.area.get('packs')).packs ?? {}) as PackStates;
  await Promise.all(Object.entries(packs).filter(([id, st]) => PACKS[id] && st.status !== 'error' && !(st.status === 'ready' && st.rev === PACKS[id]!.rev))
    .map(([id]) => install(id, d)));
  if (Object.keys(packs).some(id => !PACKS[id])) await prune(d.area);
}
