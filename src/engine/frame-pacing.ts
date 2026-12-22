import { displayRates, snapRefresh } from "./render/dynamic-resolution";

// Even frames on fast displays. A page asked for a frame at every refresh of a
// 144 Hz screen, and unable to make them all, shows one after 7 ms, the next
// after 28 and the next after 14: on an M3 six frames in ten differed from the
// one before by more than 4 ms (2026-12-22), and that reads as stutter
// whatever the average says. So the game draws at every second or third
// refresh instead, as often as it can hold evenly.
//
// - It starts at the refreshes that give 60 to 90 fps (every 2nd at 120 and
//   144 Hz, every one at 60 Hz).
// - It takes one refresh more when a quarter of the frames come late and the
//   resolution has no more to give, but never goes under 45 fps: a 60 Hz
//   screen is never held to 30, so there this changes nothing.
// - It takes one fewer after a few windows of frames on time, when the page's
//   own work would fit. Past the starting rate it does so only at full
//   resolution. A step that did not hold is barred for a while, longer each time.

export const pacingRules = {
  goalFps: 60,
  slowestFps: 45,
  // Frames per decision window.
  window: 60,
  // Share of late frames that makes it slower, and that still counts as steady.
  lateToSlow: 0.25,
  lateToSpeed: 0.05,
  // Rough windows in a row before it goes slower: a deployment has one.
  roughWindows: 2,
  // Steady windows before it tries a faster pace.
  steadyWindows: 3,
  // The page's work (90th percentile) must fit this share of a faster pace.
  workShare: 0.8,
  barMs: 8000,
  maxBarMs: 240000,
  // Windows of longer refreshes before a slower display is believed.
  slowerDisplayWindows: 3,
};

// Whether nearly all of these intervals are whole refreshes of a display.
const onGrid = (gaps: number[], refresh: number) => {
  const off = gaps.filter((g) => g < refresh / 2 || Math.abs(g - refresh * Math.round(g / refresh)) > 0.4);
  return off.length <= gaps.length * 0.1;
};

// The display's refresh interval from a window of frame intervals: the longest
// that they are all multiples of, so a machine too slow to make a single
// refresh still tells. Where a browser rounds its timestamps: the fastest tenth.
export function displayRefresh(gaps: number[]) {
  for (const hz of [...displayRates].sort((a, b) => a - b)) if (onGrid(gaps, 1000 / hz)) return 1000 / hz;
  return snapRefresh([...gaps].sort((a, b) => a - b)[Math.floor(gaps.length * 0.1)]);
}

export type Room = { less: boolean; more: boolean };

export class FramePacer {
  // Off (render reviews, tests) or while automatic quality takes its measure:
  // a frame at every refresh.
  free = false;
  // Refreshes per frame.
  every = 1;
  private refresh?: number;
  private asked?: number;
  private drawn?: number;
  private gaps: number[] = [];
  private longer = 0;
  private work: number[] = [];
  private late = 0;
  private steady = 0;
  private rough = 0;
  private barredUntil = 0;
  private barMs: number;
  constructor(private rules = pacingRules) {
    this.barMs = rules.barMs;
  }
  // The display's refresh interval, once known.
  get refreshMs() {
    return this.refresh;
  }
  // The interval frames are held to; undefined while every refresh is drawn.
  get intervalMs() {
    return this.refresh && !this.free && this.goal > 1 ? this.every * this.refresh : undefined;
  }
  // Refreshes per frame that give 60 fps or a little more.
  private get goal() {
    return this.refresh ? Math.max(1, Math.floor(1000 / this.rules.goalFps / this.refresh + 0.05)) : 1;
  }
  private get slowest() {
    return this.refresh ? Math.max(this.goal, Math.floor(1000 / this.rules.slowestFps / this.refresh + 0.05)) : 1;
  }
  // Asked at every refresh, with the animation frame's timestamp.
  due(now: number) {
    if (this.asked !== undefined) this.learn(now - this.asked);
    this.asked = now;
    if (this.free || !this.refresh || this.drawn === undefined || this.every === 1) return true;
    return now - this.drawn > (this.every - 0.5) * this.refresh;
  }
  // A frame was drawn: the page's own time for it, whether the battle is live,
  // and whether the resolution could still go down (`less`) or up (`more`).
  ran(now: number, workMs: number, active: boolean, room: Room) {
    const gap = this.drawn === undefined ? 0 : now - this.drawn;
    this.drawn = now;
    if (!this.refresh || this.free || !active || gap <= 0 || gap > 250) return;
    if (gap > (this.every + 0.5) * this.refresh) this.late++;
    this.work.push(workMs);
    if (this.work.length < this.rules.window) return;
    const late = this.late / this.work.length,
      heavy = this.work.sort((a, b) => a - b)[Math.floor(this.work.length * 0.9)];
    this.work = [];
    this.late = 0;
    if (late > this.rules.lateToSlow) {
      this.steady = 0;
      if (++this.rough < this.rules.roughWindows) return;
      // Resolution goes first, down to the starting rate.
      if (this.every >= this.slowest || (this.every >= this.goal && room.less)) return;
      this.every++;
      this.rough = 0;
      this.barredUntil = now + this.barMs;
      this.barMs = Math.min(this.rules.maxBarMs, this.barMs * 2);
      return;
    }
    this.rough = 0;
    if (late > this.rules.lateToSpeed) {
      this.steady = 0;
      return;
    }
    this.steady++;
    const faster = this.every - 1;
    if (this.steady < this.rules.steadyWindows || faster < 1 || now < this.barredUntil) return;
    if (heavy > faster * this.refresh * this.rules.workShare) return;
    if (faster < this.goal && room.more) return;
    this.every = faster;
    this.steady = 0;
  }
  private learn(gap: number) {
    if (!(gap > 0) || gap > 250) return;
    this.gaps.push(gap);
    if (this.gaps.length < this.rules.window) return;
    const gaps = this.gaps;
    this.gaps = [];
    // Skipped refreshes look like a slower display that divides this one.
    if (this.refresh && onGrid(gaps, this.refresh)) this.longer = 0;
    else {
      const seen = displayRefresh(gaps);
      if (!this.refresh || seen < this.refresh || ++this.longer >= this.rules.slowerDisplayWindows) this.show(seen);
    }
  }
  private show(refresh: number) {
    this.refresh = refresh;
    this.longer = 0;
    this.every = this.goal;
    this.work = [];
    this.late = 0;
    this.steady = 0;
    this.rough = 0;
  }
}

// `?pace=0` draws at every refresh.
export const pacingEnabled = () => typeof location === "undefined" || new URLSearchParams(location.search).get("pace") !== "0";
