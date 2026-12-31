// A site that stitches its ads into the <video> (Prime Video): the title's time is the video's less `gap`, the ads before it.
// Prime adds an ad break to the video's duration as it reaches it, so the duration less the title's length is the ads so far.
// Finer, where the site's own clock (its seekbar's "0:29:12") turns a second: the video's time less that second. The clock is
// only ever late, so the smallest such gap is the truest; one over a second larger is a new ad break, one smaller a seek back.
// shortcut: a seek back before an ad break already played keeps that break's time until the clock is seen; fine while the seek is Prime's own (its controls show)
const clock = (s: string) => s.split(':').reduce((acc, p) => acc * 60 + Number(p), 0);

export class AdGap {
  private gap: number | null = null;
  private at = NaN; // the duration the gap was measured at: a new ad break changes it
  private last = '';
  // the site's clock text ('' when its controls are hidden) at the video's time t
  see(text: string, t: number, duration: number) {
    const prev = this.last;
    this.last = text;
    if (!prev || !text || clock(text) - clock(prev) !== 1) return; // shown, hidden or a seek: not a tick
    const g = t - clock(text);
    if (this.at !== duration || nextGap(this.gap, g) !== this.gap) { this.gap = g; this.at = duration; }
  }
  // seconds (span: the title's seconds, 0 unknown)
  get(duration: number, span: number) {
    return this.gap !== null && this.at === duration ? this.gap : span > 0 && duration > span ? duration - span : 0;
  }
}

// A clock that is only ever late gives the video's time less it as the gap or more: the smallest is the truest, one over a second
// larger a new gap (an ad break, a seek). Prime's seekbar clock above, Disney+'s player time (main.ts).
export const nextGap = (gap: number | null, g: number) => gap === null || g < gap || g - gap > 1 ? g : gap;
