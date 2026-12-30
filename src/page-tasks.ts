// The page's own long tasks: script, layout and painting, whoever asked for
// them. With a frame's own work (src/app/frame.ts) they tell a freeze the page
// made from one that the browser, the graphics driver or the computer did.

interface Task {
  startTime: number;
  duration: number;
}
/** Shorter ones can't be what froze a page, and there are many of them. */
const longMs = 200,
  most = 60;

export class PageTasks {
  private tasks: Task[] = [];
  private observer?: PerformanceObserver;
  constructor() {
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
    return this.tasks.reduce((sum, t) => sum + Math.max(0, Math.min(to, t.startTime + t.duration) - Math.max(from, t.startTime)), 0);
  }
}
