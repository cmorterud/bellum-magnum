import { sightsRoom } from "../objective-markers";

// Writes the HUD only where it changed. Setting even the same text replaces
// the text node, and Chrome lays out and paints that part of the page again.
export function setText(el: { textContent: string | null }, text: string) {
  if (el.textContent !== text) el.textContent = text;
}

type MarkElement = Pick<HTMLElement, "outerHTML" | "setAttribute" | "remove">;
interface MarkRoot {
  readonly children: ArrayLike<Element>;
  insertAdjacentHTML(where: "beforeend", html: string): void;
}

const place = / style="([^"]*)"/;

// How much of a mark this far from the middle of the screen shows, so that none
// hides what he aims at. The middle of a mark decides for all of it. This was
// one mask over the whole layer, for which Chrome drew two more pictures the
// size of the screen every frame, marks or none (2026-12-28).
export function shownNearSights(dx: number, dy: number, room = { x: 160, y: 120 }) {
  const out = Math.hypot(dx / room.x, dy / room.y);
  if (out >= 1) return 1;
  return out < 0.4 ? 0.13 + out * 0.5 : 0.33 + ((out - 0.4) / 0.6) * 0.67;
}
const fades = (at: string, view: { width: number; height: number }) => {
  const x = /(?:^|;)left:(-?[\d.]+)px/.exec(at),
    y = /(?:^|;)top:(-?[\d.]+)px/.exec(at);
  if (!x || !y) return at;
  const shown = shownNearSights(+x[1] - view.width / 2, +y[1] - view.height / 2, sightsRoom(view.width, view.height));
  return shown < 1 ? `${at};filter:opacity(${shown.toFixed(2)})` : at;
};

// Marks over the battlefield (flags, jobs, men). They move whenever the view
// turns, so a mark that only moved keeps its element and gets its new place.
export class MarkLayer {
  private shown: { body: string; at: string }[] = [];
  /** `view` is the size of the screen the marks lie on: those by its middle fade. */
  write(root: MarkRoot, marks: readonly string[], view?: { width: number; height: number }) {
    const wanted = marks.filter(Boolean);
    // From the end, so removing one leaves the others' numbers alone.
    for (let i = root.children.length - 1; i >= wanted.length; i--) root.children[i].remove();
    this.shown.length = Math.min(this.shown.length, wanted.length);
    wanted.forEach((given, i) => {
      const from = place.exec(given)?.[1] ?? "",
        at = view ? fades(from, view) : from,
        mark = at === from ? given : given.replace(place, ` style="${at}"`),
        body = mark.replace(place, ""),
        was = this.shown[i];
      this.shown[i] = { body, at };
      const el = root.children[i] as MarkElement | undefined;
      if (!el) root.insertAdjacentHTML("beforeend", mark);
      else if (was?.body !== body) el.outerHTML = mark;
      else if (was.at !== at) el.setAttribute("style", at);
    });
  }
}

/** What `writeMarkup` needs of an element. */
interface MarkupRoot {
  innerHTML: string;
  querySelectorAll(selector: string): ArrayLike<{ style: { width: string } }>;
}
const share = /(?<=style="width:)[\d.]+(?=%")/g;
/**
 * Writes a part of the HUD over what it showed, and gives back what it shows now. Where only its bars have moved, only
 * they do: while a flag was being taken every flag at the top of the screen was built and laid out again, 20 times a
 * second. They move by half a percent, a pixel of the widest.
 */
export function writeMarkup(root: MarkupRoot, was: string | undefined, given: string): string {
  const shares: string[] = [],
    now = given.replace(share, (s) => {
      shares.push(String(Math.round(+s * 2) / 2));
      return shares.at(-1)!;
    });
  if (now === was) return now;
  if (was && shares.length && now.replace(share, "") === was.replace(share, "")) {
    const bars = root.querySelectorAll('[style*="width:"]');
    if (bars.length === shares.length) {
      const before = was.match(share)!;
      shares.forEach((s, i) => {
        if (s !== before[i]) bars[i].style.width = `${s}%`;
      });
      return now;
    }
  }
  root.innerHTML = now;
  return now;
}
