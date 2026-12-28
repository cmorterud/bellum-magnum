// Menus with a game controller: the D-pad or left stick moves the keyboard
// focus to the nearest control that way, A presses it, B is Escape, the right
// stick scrolls and the shoulder buttons turn a page's tabs. It works on any
// page as it stands, because it only moves the focus a keyboard already has.
import { pad, type PadFrame } from "../gamepad";

const reachable =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, [role="tab"], [tabindex]:not([tabindex="-1"]):not([role="tabpanel"])';

export type Direction = "up" | "down" | "left" | "right";
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}
/**
 * The box to go to from `from`: ahead of it, near, and preferably in line.
 * -1 when there is nothing that way.
 */
export function nearestBox(from: Box, boxes: readonly Box[], direction: Direction): number {
  const across = direction === "left" || direction === "right",
    sign = direction === "right" || direction === "down" ? 1 : -1;
  const mid = (b: Box, x: boolean) => (x ? b.left + b.right : b.top + b.bottom) / 2;
  let best = -1,
    least = Infinity;
  boxes.forEach((b, i) => {
    const centre = (mid(b, across) - mid(from, across)) * sign;
    // Distance between the facing edges; overlapping boxes may still lie ahead.
    const gap = across ? (sign > 0 ? b.left - from.right : from.left - b.right) : sign > 0 ? b.top - from.bottom : from.top - b.bottom;
    if (
      centre <= 1 ||
      gap < -Math.min(across ? b.right - b.left : b.bottom - b.top, across ? from.right - from.left : from.bottom - from.top) / 2
    )
      return;
    const aside = across ? Math.max(0, b.top - from.bottom, from.top - b.bottom) : Math.max(0, b.left - from.right, from.left - b.right);
    const score = Math.max(0, gap) + aside * (across ? 6 : 2.5) + Math.abs(mid(b, !across) - mid(from, !across)) * 0.15;
    if (score < least) {
      least = score;
      best = i;
    }
  });
  return best;
}

const boxOf = (el: Element): Box => {
  const own = el.getBoundingClientRect();
  // A tile's radio is hidden inside it: the tile is what the player sees.
  if (own.width * own.height > 150) return own;
  return el.closest("label")?.getBoundingClientRect() ?? own;
};
const visible = (el: HTMLElement) =>
  !el.closest("[inert],[hidden]") &&
  (el.getClientRects().length > 0 || !!el.closest("label")?.getClientRects().length) &&
  (el.checkVisibility?.({ visibilityProperty: true }) ?? true);
/** What the pad can go to inside `root`. */
export const padStops = (root: ParentNode) => Array.from(root.querySelectorAll<HTMLElement>(reachable)).filter(visible);

/** Moves a slider or a list one step; false when the control has no such thing. */
function adjust(el: Element | null, by: 1 | -1): boolean {
  if (el instanceof HTMLSelectElement) {
    let to = el.selectedIndex + by;
    while (el.options[to]?.disabled) to += by;
    if (!el.options[to]) return true;
    el.selectedIndex = to;
  } else if (el instanceof HTMLInputElement && el.type === "range") {
    const low = Number(el.min || 0),
      high = Number(el.max || 100),
      step = Number(el.step) || 1;
    const jump = Math.max(step, Math.round((high - low) / 20 / step) * step);
    el.value = String(Math.max(low, Math.min(high, Number(el.value) + jump * by)));
  } else return false;
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
  return true;
}
function pressEscape() {
  const at = document.activeElement ?? document.body,
    key = { key: "Escape", code: "Escape", bubbles: true, cancelable: true };
  at.dispatchEvent(new KeyboardEvent("keydown", key));
  (at.isConnected ? at : document.body).dispatchEvent(new KeyboardEvent("keyup", key));
}

const firstRepeatMs = 380,
  repeatMs = 130,
  scrollSpeed = 1500;

export class PadFocus {
  private was: boolean[] = [];
  private way: Direction | undefined;
  private next = 0;
  /** `root`: the layer in front, the only one the pad may move in. */
  constructor(private readonly root: () => HTMLElement) {}

  /** Buttons down now were pressed for something else: they count again once let go. */
  settle(frame: PadFrame) {
    this.was = [...frame.buttons];
    this.way = undefined;
  }
  step(frame: PadFrame, dt: number, now: number) {
    const pressed = (b: number) => frame.buttons[b] && !this.was[b];
    const go = this.direction(frame);
    const hit = { a: pressed(pad.a), b: pressed(pad.b) || pressed(pad.start), tab: Number(pressed(pad.rb)) - Number(pressed(pad.lb)) };
    this.was = [...frame.buttons];
    if (go !== this.way) {
      this.way = go;
      this.next = now + firstRepeatMs;
      if (go) this.move(go);
    } else if (go && now >= this.next) {
      this.next = now + repeatMs;
      this.move(go);
    }
    if (Math.abs(frame.right.y) > 0.05) this.scroll(frame.right.y * scrollSpeed * dt);
    if (hit.tab) this.turn(hit.tab as 1 | -1);
    if (hit.b) pressEscape();
    else if (hit.a) this.press();
  }

  private direction(f: PadFrame): Direction | undefined {
    if (f.buttons[pad.up]) return "up";
    if (f.buttons[pad.down]) return "down";
    if (f.buttons[pad.left]) return "left";
    if (f.buttons[pad.right]) return "right";
    const { x, y } = f.left;
    if (Math.hypot(x, y) < 0.55) return undefined;
    return Math.abs(x) > Math.abs(y) ? (x > 0 ? "right" : "left") : y > 0 ? "down" : "up";
  }
  private current() {
    const at = document.activeElement as HTMLElement | null;
    return at && at !== document.body && this.root().contains(at) && at.matches(reachable) && visible(at) ? at : undefined;
  }
  private focus(el: HTMLElement) {
    el.focus({ preventScroll: true, focusVisible: true } as FocusOptions);
    const box = boxOf(el);
    if (box.top < 70 || box.bottom > innerHeight - 20) (el.closest("label") ?? el).scrollIntoView({ block: "center" });
  }
  private move(way: Direction) {
    const at = this.current();
    const all = padStops(this.root()),
      stops = all.filter((el) => el !== at);
    if (!at) {
      const inView = stops.filter((el) => {
        const b = boxOf(el);
        return b.bottom > 0 && b.top < innerHeight;
      });
      const first = inView.find((el) => el.id === "primary") ?? inView[0] ?? stops[0];
      if (first) this.focus(first);
      return;
    }
    if ((way === "left" || way === "right") && adjust(at, way === "right" ? 1 : -1)) return;
    // A slider keeps left and right for itself, so with nothing above or below it
    // (the bar that holds Play) those go to the control before or after it.
    const beside = way === "down" ? 1 : way === "up" ? -1 : 0,
      to = stops[nearestBox(boxOf(at), stops.map(boxOf), way)] ?? (beside ? all[all.indexOf(at) + beside] : undefined);
    if (to) this.focus(to);
  }
  private press() {
    const at = this.current();
    if (!at) return this.move("down");
    if (at instanceof HTMLSelectElement) {
      if (at.selectedIndex === at.options.length - 1) at.selectedIndex = -1;
      adjust(at, 1);
    } else at.click();
  }
  private turn(by: 1 | -1) {
    const row = Array.from(this.root().querySelectorAll<HTMLElement>('[role="tablist"], [data-pad-tabs]')).find(visible);
    if (!row) return;
    const tabs = Array.from(row.querySelectorAll<HTMLElement>('[role="tab"], a[data-page]')).filter(visible);
    const at = tabs.findIndex((t) => t.getAttribute("aria-selected") === "true" || t.hasAttribute("aria-current"));
    const to = tabs[(at + by + tabs.length) % tabs.length];
    if (!to) return;
    to.click();
    if (to.isConnected) this.focus(to);
  }
  private scroll(by: number) {
    let el: HTMLElement | null = this.current() ?? this.root();
    while (el && el !== document.body && !(el.scrollHeight > el.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(el).overflowY)))
      el = el.parentElement;
    if (el && el !== document.body) el.scrollTop += by;
    else {
      // The layer in front may scroll something inside it, like the start briefing's panel.
      const inside = Array.from(this.root().querySelectorAll<HTMLElement>("*")).find(
        (c) => c.scrollHeight > c.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(c).overflowY),
      );
      if (inside && this.root() !== document.body) inside.scrollTop += by;
      else scrollBy(0, by);
    }
  }
}
