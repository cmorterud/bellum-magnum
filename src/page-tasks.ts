// The page's own long tasks: script, layout and painting, whoever asked for
// them. With a frame's own work (src/app/frame.ts) they tell a freeze the page
// made from one that the browser, the graphics driver or the computer did.

interface Task {
  startTime: number;
  duration: number;
}
/** Shorter ones can't be what froze a page, and there are many of them. */
const longMs = 200,
  most = 60,
  /** A timer that only looks at the clock. */
  beatMs = 100;
const during = (tasks: readonly Task[], from: number, to: number) =>
  tasks.reduce((sum, t) => sum + Math.max(0, Math.min(to, t.startTime + t.duration) - Math.max(from, t.startTime)), 0);

export class PageTasks {
  private tasks: Task[] = [];
  private observer?: PerformanceObserver;
  /** When no timer of the page's came. */
  private gaps: Task[] = [];
  private beatAt = performance.now();
  constructor() {
    setInterval(() => this.beat(performance.now()), beatMs);
    try {
      // Chrome and its like only.
      if (!PerformanceObserver.supportedEntryTypes.includes("longtask")) return;
      this.observer = new PerformanceObserver((list) => this.keep(list.getEntries()));
      this.observer.observe({ type: "longtask" });
    } catch {
      this.observer = undefined;
    }
  }
  private keep(tasks: readonly Task[]) {
    for (const { startTime, duration } of tasks) if (duration >= longMs) this.tasks.push({ startTime, duration });
    this.tasks = this.tasks.slice(-most);
  }
  /** Milliseconds of them between two times of the page's clock; undefined where the browser doesn't tell. */
  between(from: number, to: number): number | undefined {
    if (!this.observer) return undefined;
    this.keep(this.observer.takeRecords());
    return during(this.tasks, from, to);
  }
  private beat(now: number) {
    const late = now - this.beatAt - beatMs;
    if (late >= longMs) this.gaps = [...this.gaps, { startTime: this.beatAt, duration: now - this.beatAt }].slice(-most);
    this.beatAt = now;
  }
  /**
   * Milliseconds between the two in which the page's timers stood still too. Of a freeze that the page did not make,
   * it tells one where only the pictures stopped (the browser's drawing, the graphics driver) from one where the
   * whole page or computer did.
   */
  timersStill(from: number, to: number) {
    // The timer that ends the gap may come after the picture that did.
    return during([...this.gaps, { startTime: this.beatAt, duration: Math.max(0, performance.now() - this.beatAt - beatMs) }], from, to);
  }
}
