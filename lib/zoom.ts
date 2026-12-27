// Two-finger zoom and pan of the video: the math, kept pure for the tests. gestures.ts applies the result.
export interface Zoom { s: number; x: number; y: number } // transform: translate(x, y) scale(s), origin at the box's top left
export interface Box { left: number; top: number; width: number; height: number } // the box before the transform
export interface Pinch { z: Zoom; d: number; cx: number; cy: number } // the zoom, finger distance and content point under the fingers at the start
export const NONE: Zoom = {s: 1, x: 0, y: 0};
const MAX = 5;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
type Pt = {x: number; y: number};
const mid = (a: Pt, b: Pt) => ({x: (a.x + b.x) / 2, y: (a.y + b.y) / 2});

export function pinchStart(z: Zoom, box: Box, a: Pt, b: Pt): Pinch {
  const m = mid(a, b);
  return {z, d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), cx: (m.x - box.left - z.x) / z.s, cy: (m.y - box.top - z.y) / z.s};
}

// The content point that was under the fingers stays under their midpoint; the video never leaves its box.
export function pinchMove(p: Pinch, box: Box, a: Pt, b: Pt): Zoom {
  const m = mid(a, b), s = clamp(p.z.s * Math.hypot(a.x - b.x, a.y - b.y) / p.d, 1, MAX);
  if (s < 1.05) return NONE;
  return {s, x: clamp(m.x - box.left - p.cx * s, box.width * (1 - s), 0), y: clamp(m.y - box.top - p.cy * s, box.height * (1 - s), 0)};
}
