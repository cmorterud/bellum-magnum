// How long the website and the menus take to answer a click or a key, for the
// owner's health page (docs/HEALTH.md; Cody, 2027-01-01: slow menus make people
// leave). The browser itself times each press up to the next picture (Event
// Timing). One it can't time is not called quick: then nothing is said.
// What is pressed in a battle isn't measured here: its frames are
// (src/visit-minutes.ts), and it would drown the menus.

/** Longer than this is felt as a wait, and longer than the second as a page that hangs (web.dev/articles/inp). */
export const slowMs = 200,
  verySlowMs = 500;

export type ClickPlace = "site" | "menu" | "battle";
/** Pressed longer ago than this, it has nothing to do with his leaving. */
const lastPressMs = 30_000;
/** What a "clicks" carries, in order. `last`, as the page closes soon after a press: whether that one was slow, 1 or 0; otherwise -1. */
export const clickNumbers = ["site", "siteSlow", "siteVerySlow", "menu", "menuSlow", "menuVerySlow", "worstMs", "last"] as const;

interface Press {
  at: number;
  place: ClickPlace;
  what: string;
  /** The longest of its events so far, once over slowMs. */
  slowFor?: number;
  counted: number;
}
/** As much of PerformanceEventTiming as is used. */
export interface Timed {
  startTime: number;
  duration: number;
  interactionId?: number;
}
const modifiers = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock"]);
const mostKept = 30;
/** One press can be two events: a click on a label is another on its box. */
const sameMs = 10;

/** The name our own code gave what was pressed: never what it says or what was typed. */
export function pressedName(target: EventTarget | null): string {
  const at = (target as Element | null)?.closest?.<HTMLElement>("button, a, label, input, select, summary");
  const name = at && (at.id || at.getAttribute("data-value") || at.getAttribute("name") || at.classList[0] || at.localName);
  return (name || "page").replace(/[^\w-]/g, "").slice(0, 40);
}

export class ClickWaits {
  /** Where he is now: the page says, and then the game. */
  place?: () => ClickPlace;
  private presses: Press[] = [];
  private n = [0, 0, 0, 0, 0, 0];
  private worst = { ms: 0, name: "" };
  /** The latest press while no picture has followed it. */
  private unanswered?: Press;
  private collect = () => {};

  press(at: number, what: string, place = this.place?.() ?? "site") {
    if (place === "battle" || at - (this.presses.at(-1)?.at ?? -Infinity) < sameMs) return;
    const press: Press = { at, place, what, counted: 0 };
    this.presses = [...this.presses.slice(1 - mostKept), press];
    this.n[place === "site" ? 0 : 3]++;
    this.unanswered = press;
    return press;
  }
  answered(press: Press) {
    if (this.unanswered === press) this.unanswered = undefined;
  }

  timed({ startTime, duration, interactionId }: Timed) {
    if (!interactionId || duration <= slowMs) return;
    // The button goes down before it is a click, which may be heard of late.
    const press = this.presses.find((p) => p.at >= startTime - 1 && p.at <= startTime + duration);
    if (!press) return;
    this.answered(press);
    this.slow(press, duration);
  }
  private slow(press: Press, ms: number) {
    press.slowFor = Math.max(press.slowFor ?? 0, ms);
    const level = ms > verySlowMs ? 2 : 1,
      first = press.place === "site" ? 1 : 4;
    for (; press.counted < level; press.counted++) this.n[first + press.counted]++;
    if (ms > this.worst.ms) this.worst = { ms, name: `${press.place}: ${press.what}` };
  }

  /** What there is to say since the last time; undefined for nothing. `closing`: the page goes. */
  take(now: number, closing = false): { text: string; n: number[] } | undefined {
    this.collect();
    // He closed it while it hung: no browser tells of that one.
    if (closing && this.unanswered && now - this.unanswered.at > slowMs) this.slow(this.unanswered, now - this.unanswered.at);
    const latest = this.presses.at(-1),
      last = closing && latest && now - latest.at < lastPressMs ? Number(!!latest.slowFor) : -1;
    if (last < 0 && !this.n.some(Boolean)) return undefined;
    const said = { text: this.worst.name, n: [...this.n, this.worst.ms, last] };
    this.n = [0, 0, 0, 0, 0, 0];
    this.worst = { ms: 0, name: "" };
    return said;
  }

  /** False where the browser doesn't time presses. */
  watch(page: Window & typeof globalThis): boolean {
    const Observer = page.PerformanceObserver;
    if (!Observer?.supportedEntryTypes?.includes("event") || !("interactionId" in (page.PerformanceEventTiming?.prototype ?? {})))
      return false;
    // A page out of sight draws nothing, which is no wait of his.
    let hiddenAt = -Infinity;
    const heard = (entries: PerformanceEntryList) => {
      for (const e of entries as unknown as Timed[]) if (e.startTime + e.duration < hiddenAt || e.startTime > hiddenAt) this.timed(e);
    };
    const observer = new Observer((list) => heard(list.getEntries()));
    observer.observe({ type: "event", durationThreshold: slowMs } as PerformanceObserverInit);
    this.collect = () => heard(observer.takeRecords());
    page.document.addEventListener("visibilitychange", () => {
      hiddenAt = page.performance.now();
      this.unanswered = undefined;
    });
    const pressed = (e: Event, what: string, place?: ClickPlace) => {
      const press = e.isTrusted && this.press(e.timeStamp, what, place);
      if (press) page.requestAnimationFrame(() => setTimeout(() => this.answered(press)));
    };
    const quiet = { passive: true, capture: true };
    // A click made by a key has no detail: the key is counted.
    page.addEventListener("click", (e) => e.detail && pressed(e, pressedName(e.target)), quiet);
    page.addEventListener(
      "keydown",
      (e) => {
        if (e.repeat || modifiers.has(e.key)) return;
        // Escape opens the menu. Which other key it was is nobody's business: he may be typing.
        if (e.key === "Escape") pressed(e, "Escape", this.place?.() === "battle" ? "menu" : undefined);
        else pressed(e, "key");
      },
      quiet,
    );
    return true;
  }
}
