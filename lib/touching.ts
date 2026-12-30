// Is a finger (or mouse button) down on the page? Redrawing the lines while one is, say in the middle of a swipe on the lines below the video,
// replaces the element under it and the swipe is lost, so a redraw that is not urgent waits for `whenIdle`.
export interface Touching { whenIdle(fn: () => void): void; down(): boolean }

const STALE_MS = 10_000; // a pointer whose up we never saw (it ended outside the page) stops counting after this long
export function createTouching(target: EventTarget, settle = 350): Touching {
  const downs = new Map<number, number>(); // pointerId -> when it went down
  const waiting: (() => void)[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  const down = () => { const now = Date.now(); for (const [id, t] of downs) if (now - t > STALE_MS) downs.delete(id); return downs.size > 0; };
  const flush = () => { timer = undefined; if (down()) return; for (const f of waiting.splice(0)) f(); };
  // capture on the page's window: the overlay stops these events before they bubble, and a swipe's own handlers run after this
  const id = (e: Event) => (e as PointerEvent).pointerId ?? 0;
  target.addEventListener('pointerdown', e => { downs.set(id(e), Date.now()); }, true);
  for (const t of ['pointerup', 'pointercancel']) target.addEventListener(t, e => {
    downs.delete(id(e));
    if (waiting.length && !downs.size) { clearTimeout(timer); timer = setTimeout(flush, settle); } // a moment after the last one: a tap's click and a double tap's second tap are still to come
  }, true);
  return {
    down,
    whenIdle(fn) {
      if (!down() && !timer) fn();
      else { waiting.push(fn); if (!down() && !timer) timer = setTimeout(flush, settle); }
    },
  };
}

export const touching = createTouching(typeof window === 'undefined' ? new EventTarget() : window);
