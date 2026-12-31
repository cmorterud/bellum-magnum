// Automatic resolution on High (after cordon's dyn-res). The canvas pixel
// ratio steps between 1 (the old fixed canvas) and the screen's own ratio (up
// to 2, so Retina is sharp), by frame times:
//
// - the lowest step is pixel ratio 1: exactly the old canvas, every pass
//   included, so it never costs more than before;
//   (On a basic computer it may be less: `least`, src/graphics-quality.ts.)
// - it climbs a step while frames keep up with the display (or 60 fps on a
//   faster one), and drops as soon as they don't. A step that had to be
//   dropped is barred for a while, doubling each time, so it doesn't see-saw
//   at the edge of the budget;
// - it never climbs while the pace is slowed (src/engine/frame-pacing.ts).
//   Frames held to 48 a second come on time, which looked like headroom: a
//   MacBook Air that had held 72 went to four times the pixels after one rough
//   spell, heated up and fell to 35 (2026-12-23).
// - before it climbs it asks how long the graphics chip takes over a picture
//   now (frame-cost.ts), where the browser can tell, and stays when the larger
//   one would not fit. Pictures on time say nothing about how much room is
//   left: a chip at 12 of its 13.9 ms went up a step three times in a minute,
//   came back down each time, and two late pictures in three fell in those
//   seconds (MacBook Air, 2026-12-24).
//
// The whole canvas steps, not just the 3D scene: the final pass (bloom mix,
// sharpening, grain, vignette) and the UI layers run at canvas resolution, and
// scaling only the scene left them at full Retina size, ~2.8 ms more than the
// old canvas on Spring Offensive on an M3 (2026-12-07 profiles).
//
// Not every browser can time the graphics chip, so frame intervals are the
// first signal: a frame that keeps pace with the display's refresh.
// The refresh interval is learned from the fastest frames seen, including the
// landing page's, snapped to a common rate.
//
// `?dynres=0` keeps the old fixed 1x canvas.

export const dynamicResolutionRules = {
  maxPixelRatio: 2,
  // Frame rate that counts as keeping up, even on a faster display: a 120 Hz
  // screen at a steady 60 fps gets the sharper image rather than more frames.
  targetFps: 60,
  // Steps between the floor and full resolution.
  steps: 4,
  // Frames per decision window.
  window: 45,
  // Mean interval over the refresh interval that counts as missing frames.
  missAt: 1.12,
  // The same for frames held to an even pace (src/engine/frame-pacing.ts), which are exact.
  pacedMissAt: 1.06,
  // ... and that drops two steps at once.
  bigMissAt: 1.6,
  // Mean interval under which frames are keeping pace (vsync jitter).
  keepAt: 1.04,
  // Windows in a row that must keep pace before a step up.
  keepWindows: 2,
  // A dropped step is barred for this long at first (ms), doubling to the max.
  barMs: 8000,
  maxBarMs: 120000,
  // Share of the budget the larger picture may take, reckoned by its pixels. A
  // little over the whole at first: a chip with little to do runs slower than
  // it can. Once that step has been dropped, less than the whole.
  fits: 1.1,
  fitsAgain: 0.8,
  // Too much: asked again after this long (ms).
  askAgainMs: 10000,
  // Frames this long (ms) at the lowest step, for so many spells of this many ms
  // in a row: under 20 a second a coarser picture is better than a slower one
  // (`lastRatio`). It stays until frames are this short, when the lowest step
  // would do as well. Spells are timed, as 45 frames take ten seconds there, and
  // one frame counts for no more than `crawlMostMs`, so a freeze is not a crawl.
  // Where frames are still that long after as many spells more, the sun's shadows
  // go too (`shadeless`), and come back with the picture.
  crawlMs: 50,
  crawlSpellMs: 4000,
  crawlSpells: 2,
  crawlMostMs: 500,
  walkMs: 22,
};

export const displayRates = [240, 165, 144, 120, 100, 90, 75, 60, 50, 30];

// The display's refresh interval nearest to a frame interval.
export function snapRefresh(ms: number) {
  let best = 1000 / 60;
  for (const hz of displayRates) if (Math.abs(1000 / hz - ms) < Math.abs(best - ms)) best = 1000 / hz;
  return best;
}

export const pixelRatioFor = (devicePixelRatio: number, rules = dynamicResolutionRules) =>
  Math.max(1, Math.min(rules.maxPixelRatio, devicePixelRatio || 1));

/** What a picture costs the graphics chip: ms, undefined while it is being found out, null if it can't be. */
export interface CostGauge {
  ask(): number | null | undefined;
  rest(): void;
}

export class DynamicResolution {
  // Lowest scale: pixel ratio 1 (or `least`) as a share of the screen's ratio.
  readonly floor: number;
  level = 0;
  private samples: number[] = [];
  private refreshMs?: number;
  private kept = 0;
  private clock = 0;
  private barredUntil = new Map<number, number>();
  private barMs: number;
  // Below the lowest step, for how many spells frames crawled (or no longer do), and the spell so far.
  private crawling = false;
  private stillCrawling = false;
  private crawls = 0;
  private spellMs = 0;
  private spellFrames = 0;
  // Steps that had to be dropped.
  private dropped = new Set<number>();
  constructor(
    private maxRatio: number,
    private rules = dynamicResolutionRules,
    private gauge?: CostGauge,
    /** The pixel ratio of the lowest step: under 1 on a computer that can't keep up at 1. */
    private least = 1,
    /** The pixel ratio for a computer that crawls even at `least`. */
    private lastRatio = least,
  ) {
    this.maxRatio = Math.max(1, maxRatio);
    this.floor = Math.min(1, least) / this.maxRatio;
    this.barMs = rules.barMs;
  }
  get scale() {
    return this.crawling ? this.lastRatio / this.maxRatio : this.scaleAt(this.level);
  }
  private scaleAt(level: number) {
    return this.floor >= 1 ? 1 : this.floor + ((1 - this.floor) * level) / this.rules.steps;
  }
  // Whether the graphics chip has room for a step's picture: undefined until it is known.
  private fits(step: number, budget: number) {
    const ms = this.gauge ? this.gauge.ask() : null;
    if (ms === undefined) return undefined;
    const larger = (this.scaleAt(step) / this.scale) ** 2;
    return ms === null || ms * larger <= budget * (this.dropped.has(step) ? this.rules.fitsAgain : this.rules.fits);
  }
  // The canvas pixel ratio for the current step: `least` up to the screen's ratio.
  get pixelRatio() {
    return this.scale * this.maxRatio;
  }
  // On the last step of all, where edges aren't smoothed either.
  get last() {
    return this.crawling;
  }
  // Too slow even so: better without shadows.
  get shadeless() {
    return this.stillCrawling;
  }
  // Whether the picture could still be coarser or sharper.
  get room() {
    return { less: this.level > 0, more: this.floor < 1 && this.level < this.rules.steps };
  }
  get refresh() {
    return this.refreshMs;
  }
  // Whether this frame ends a spell that begins or ends the crawl.
  private crawl(ms: number, active: boolean) {
    if (this.lastRatio >= this.least || this.level > 0 || !active || !(ms > 0)) {
      this.crawls = this.spellMs = this.spellFrames = 0;
      return false;
    }
    this.spellMs += Math.min(ms, this.rules.crawlMostMs);
    this.spellFrames++;
    if (this.spellMs < this.rules.crawlSpellMs) return false;
    const mean = this.spellMs / this.spellFrames;
    this.spellMs = this.spellFrames = 0;
    // Counted up while it is too slow for the step it is on, and down while it is fast enough for the one before.
    if (mean > this.rules.crawlMs) this.crawls = Math.max(0, this.crawls) + 1;
    else this.crawls = mean < this.rules.walkMs ? Math.min(0, this.crawls) - 1 : 0;
    if (Math.abs(this.crawls) < this.rules.crawlSpells) return false;
    const before = this.crawling;
    this.stillCrawling = before && this.crawls > 0;
    this.crawling = this.crawls > 0;
    this.crawls = 0;
    return this.crawling !== before;
  }
  // One frame's interval. Returns the new scale when it changes. Frames while
  // inactive (menus, pause, review) only teach the refresh interval. `pacedMs`
  // is the interval frames are held to, if they are, and `slowed` whether that
  // is slower than the pace aims for.
  frame(ms: number, active: boolean, pacedMs?: number, slowed = false): number | undefined {
    if (this.crawl(ms, active)) return this.scale;
    if (!(ms > 0) || ms > 250) return undefined;
    this.clock += ms;
    this.samples.push(ms);
    if (this.samples.length < this.rules.window) return undefined;
    const sorted = [...this.samples].sort((a, b) => a - b),
      mean = this.samples.reduce((a, b) => a + b, 0) / this.samples.length;
    this.samples = [];
    // The fastest tenth of a window is close to the refresh interval when the
    // display is the limit; keep the fastest rate ever seen.
    const fast = snapRefresh(sorted[Math.floor(sorted.length * 0.1)]);
    this.refreshMs = Math.min(this.refreshMs ?? fast, fast);
    if (!active || this.floor >= 1) {
      this.kept = 0;
      this.gauge?.rest();
      return undefined;
    }
    const budget = pacedMs ?? Math.max(this.refreshMs, 1000 / this.rules.targetFps),
      missAt = pacedMs ? this.rules.pacedMissAt : this.rules.missAt,
      before = this.level;
    if (this.crawling) return undefined;
    if (mean > budget * missAt && this.level > 0) {
      const drop = mean > budget * this.rules.bigMissAt ? 2 : 1;
      this.barredUntil.set(this.level, this.clock + this.barMs);
      this.dropped.add(this.level);
      this.barMs = Math.min(this.rules.maxBarMs, this.barMs * 2);
      this.level = Math.max(0, this.level - drop);
      this.kept = 0;
    } else if (mean < budget * this.rules.keepAt && !slowed) {
      this.kept++;
      const next = this.level + 1;
      if (this.kept >= this.rules.keepWindows && next <= this.rules.steps && (this.barredUntil.get(next) ?? 0) <= this.clock) {
        const fits = this.fits(next, budget);
        if (fits === undefined) return undefined;
        if (fits) this.level = next;
        else this.barredUntil.set(next, this.clock + this.rules.askAgainMs);
        this.kept = 0;
      }
    } else this.kept = 0;
    if (!this.kept) this.gauge?.rest();
    return this.level === before ? undefined : this.scale;
  }
}

export const dynamicResolutionEnabled = () => typeof location === "undefined" || new URLSearchParams(location.search).get("dynres") !== "0";
