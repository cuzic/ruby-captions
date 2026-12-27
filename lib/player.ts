// What the content script's parts (content.ts, gestures.ts) ask of the player: seeking and the OSD.
import {FROM_ISO, type SeekPost} from './messages';

// Netflix seeks through its own player API (setting currentTime breaks playback): main.ts does it in the page
export function seek(to: {toMs: number} | {deltaMs: number}) {
  window.postMessage({source: FROM_ISO, type: 'seek', ...to} satisfies SeekPost, location.origin);
}

// The short text over the video (speed, levels); content.ts shows it once its overlay is up.
let show: ((text: string) => void) | null = null;
export const setOsd = (f: (text: string) => void) => { show = f; };
export const osd = (text: string) => show?.(text);
