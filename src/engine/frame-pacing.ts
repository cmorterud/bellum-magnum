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
//   resolution. A step that did not hold is barred for a while, longer each time
//   until one holds.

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
  // The page's work (90th percentile) must fit this share of a pace faster than
  // the starting one, and of the starting pace on the way back to it. An M3 at
  // 72 fps with work at 0.96 of its pace had 4 late frames in a hundred
  // (2026-12-24). At 0.8 it could never have come back to that pace from 48.
  workShare: 0.8,
  returnShare: 0.95,
  barMs: 8000,
  maxBarMs: 240000,
  // A faster pace that lasted this long did hold: the next bar is a short one.
  heldMs: 30000,
  // Windows of longer refreshes before a slower display is believed.
  slowerDisplayWindows: 3,
};

// Whether these intervals are whole refreshes of a display. The timestamps of
// single frames wobble (by up to 0.8 ms on an M3 at 144 Hz, 2026-12-22), but a
// long one is followed by a short one, so their average is exact. That is what
// tells 144 Hz drawn at every second refresh (13.9 ms) from 75 Hz (13.3 ms).
const onGrid = (gaps: number[], refresh: number) => {
  const wobble = Math.min(1.2, refresh * 0.2);
  let time = 0,
    refreshes = 0,
    off = 0;
  for (const g of gaps) {
    const n = Math.round(g / refresh);
    if (n < 1 || Math.abs(g - refresh * n) > wobble) off++;
    else {
      time += g;
      refreshes += n;
    }
  }
  return off <= gaps.length * 0.1 && Math.abs(time / refreshes / refresh - 1) < 0.01;
};

// The display's refresh interval from a window of frame intervals: the longest
// that they are all multiples of, so a machine too slow to make a single
// refresh still tells. Undefined where none fits.
function fittingRefresh(gaps: number[]) {
  for (const hz of [...displayRates].sort((a, b) => a - b)) if (onGrid(gaps, 1000 / hz)) return 1000 / hz;
  return undefined;
}

// The same, guessed from the fastest tenth where no rate fits.
export function displayRefresh(gaps: number[]) {
  return fittingRefresh(gaps) ?? snapRefresh([...gaps].sort((a, b) => a - b)[Math.floor(gaps.length * 0.1)]);
}

export type Room = { less: boolean; more: boolean };

export class FramePacer {
  // Off (render reviews, tests) or while automatic quality takes its measure:
  // a frame at every refresh.
  free = false;
  // Refreshes per frame.
  every = 1;
  private refresh?: number;
  // Whether that came from intervals that fit it, not from a guess.
  private fitted = false;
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
  private wentUp = 0;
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
  // Held below the rate it starts from: the time to spare belongs to the way
  // back up, not to a sharper picture.
  get slowed() {
    return !this.free && this.every > this.goal;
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
      if (now - this.wentUp > this.rules.heldMs) this.barMs = this.rules.barMs;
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
    const share = faster < this.goal ? this.rules.workShare : this.rules.returnShare;
    if (heavy > faster * this.refresh * share) return;
    if (faster < this.goal && room.more) return;
    this.every = faster;
    this.wentUp = now;
    this.steady = 0;
  }
  private learn(gap: number) {
    if (!(gap > 0) || gap > 250) return;
    this.gaps.push(gap);
    if (this.gaps.length < this.rules.window) return;
    const gaps = this.gaps;
    this.gaps = [];
    // Skipped refreshes look like a slower display that divides this one.
    if (this.refresh && onGrid(gaps, this.refresh)) {
      this.longer = 0;
      this.fitted = true;
      return;
    }
    const fit = fittingRefresh(gaps);
    // A guess never replaces a rate that has fitted.
    if (!fit && this.fitted) return;
    const seen = fit ?? displayRefresh(gaps);
    if (!this.refresh || seen < this.refresh || (fit && !this.fitted) || ++this.longer >= this.rules.slowerDisplayWindows) {
      this.fitted = !!fit;
      if (seen !== this.refresh) this.show(seen);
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
