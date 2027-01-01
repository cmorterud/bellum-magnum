// Safari puts a bar over the page for some seconds each time a page takes the
// mouse ("press Esc to show your pointer"), and makes the page 47 pixels lower
// while it is there. So every Resume changed the size of the picture twice, and
// Safari on a Mac stood still for 2 to 4 seconds after each change, in the
// battle or, when the bar went just before Escape, in the menu (Cody's pause
// test, 2027-01-01; Chrome has no such bar).
//
// Now the page keeps its size under the bar. Its foot stays where it was, so
// nothing on the screen moves and the bar covers the top strip until it goes.

export interface Size {
  width: number;
  height: number;
}
/** The most a browser's bar takes of the page's height. */
const barMost = 90;
/** The bar comes with the mouse: within this long of it. */
const withinMs = 1000;
/** A bar that stays longer than this isn't going: the page then takes the size it has. */
export const longestMs = 30_000;

/** Off only to measure what it saves (pause-test.ts). */
export const keepView = { on: true };

/** Tells a browser's bar from a window that somebody made smaller. */
export class BarWatch {
  /** The size the page keeps while the bar is up. */
  held?: Size;
  private mouseAt = -Infinity;
  constructor(private size: Size) {}
  /** The browser took the mouse. */
  mouseTaken(now: number) {
    this.mouseAt = now;
  }
  /** The window has a new size. True when the page needn't know. */
  resized(to: Size, now: number): boolean {
    const was = this.held ?? this.size,
      bar = was.height - to.height;
    this.size = to;
    if (to.width === was.width && this.held && bar >= 0 && bar <= barMost) {
      if (!bar) this.held = undefined;
      return true;
    }
    if (to.width === was.width && bar > 0 && bar <= barMost && now - this.mouseAt < withinMs) {
      this.held = was;
      return true;
    }
    this.held = undefined;
    return false;
  }
  /** The bar has stayed too long. */
  giveUp() {
    this.held = undefined;
  }
}

/** Before anything else on the page listens for its size. */
export function keepViewUnderBar() {
  const real = Object.getOwnPropertyDescriptor(window, "innerHeight")?.get?.bind(window);
  if (!real) return;
  const now = (): Size => ({ width: innerWidth, height: real() as number });
  const watch = new BarWatch(now());
  let patience: ReturnType<typeof setTimeout> | undefined;
  // What is placed by the window's height is placed by the page's.
  Object.defineProperty(window, "innerHeight", { configurable: true, get: () => watch.held?.height ?? real() });
  const show = () => {
    const { style } = document.body,
      { held } = watch;
    // `contain` makes the body the frame of all that is fixed to the window.
    style.contain = held ? "layout" : "";
    style.position = held ? "absolute" : "";
    style.inset = held ? "auto 0 0" : "";
    style.height = held ? `${held.height}px` : "";
  };
  document.addEventListener(
    "pointerlockchange",
    () => keepView.on && document.pointerLockElement && watch.mouseTaken(performance.now()),
    true,
  );
  addEventListener(
    "resize",
    (e) => {
      const before = watch.held,
        unseen = watch.resized(now(), performance.now());
      if (unseen) e.stopImmediatePropagation();
      if (watch.held === before) return;
      show();
      clearTimeout(patience);
      if (watch.held)
        patience = setTimeout(() => {
          watch.giveUp();
          show();
          dispatchEvent(new Event("resize"));
        }, longestMs);
    },
    true,
  );
}
