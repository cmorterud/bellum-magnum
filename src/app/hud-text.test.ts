import { describe, expect, it } from "vitest";
import { HudBeat } from "./hud-beat";
import { MarkLayer, setText, shownNearSights, writeMarkup } from "./hud-text";

// Just enough of a page: children that know how to be rewritten.
function page() {
  const writes: string[] = [];
  const children: Element[] = [];
  const element = (html: string) => {
    const el = {
      html,
      get outerHTML() {
        return el.html;
      },
      set outerHTML(next: string) {
        writes.push("built");
        children[children.indexOf(el as unknown as Element)] = element(next);
      },
      setAttribute(name: string, value: string) {
        writes.push("moved");
        el.html = el.html.replace(/ style="[^"]*"/, ` ${name}="${value}"`);
      },
      remove() {
        writes.push("removed");
        children.splice(children.indexOf(el as unknown as Element), 1);
      },
    };
    return el as unknown as Element;
  };
  const root = {
    children,
    insertAdjacentHTML(_: "beforeend", html: string) {
      writes.push("built");
      children.push(element(html));
    },
  };
  return { root, writes, html: () => children.map((c) => c.outerHTML) };
}
const mark = (id: string, x: number) => `<div class="objective" style="left:${x}px;top:5px"><i style="width:1px"></i>${id}</div>`;

describe("the HUD's writes", () => {
  it("leaves text alone that has not changed", () => {
    let writes = 0,
      text = "8";
    const el = {
      get textContent() {
        return text;
      },
      set textContent(next: string) {
        writes++;
        text = next;
      },
    };
    setText(el, "8");
    expect(writes).toBe(0);
    setText(el, "9");
    expect([writes, text]).toEqual([1, "9"]);
  });

  it("moves a mark without building it again", () => {
    const { root, writes, html } = page(),
      layer = new MarkLayer();
    layer.write(root, [mark("A", 1), "", mark("B", 2)]);
    layer.write(root, [mark("A", 1), "", mark("B", 3)]);
    expect(writes).toEqual(["built", "built", "moved"]);
    expect(html()).toEqual([mark("A", 1), mark("B", 3)]);
  });

  it("fades a mark as it nears the crosshair, and no other", () => {
    // What the mask over the layer let through: 13% in the middle, 33% at two fifths out, all at the rim.
    expect([0, 64, 160, 400].map((x) => +shownNearSights(x, 0).toFixed(2))).toEqual([0.13, 0.33, 1, 1]);
    expect(shownNearSights(0, -48)).toBeCloseTo(0.33);
    expect(shownNearSights(0, 120)).toBe(1);
    const { root, writes, html } = page(),
      layer = new MarkLayer(),
      view = { width: 1000, height: 10 };
    layer.write(root, [mark("A", 100), mark("B", 500)], view);
    expect(html()).toEqual([mark("A", 100), mark("B", 500).replace("top:5px", "top:5px;filter:opacity(0.13)")]);
    // Off to the side it is whole again, and was never built anew.
    layer.write(root, [mark("A", 100), mark("B", 700)], view);
    expect(html()[1]).toBe(mark("B", 700));
    expect(writes).toEqual(["built", "built", "moved"]);
  });

  it("always ends on the marks it was given", () => {
    const { root, html } = page(),
      layer = new MarkLayer();
    const steps = [
      [mark("A", 1), mark("B", 2), mark("C", 3)],
      [mark("B", 2), mark("C", 4)],
      [],
      [mark("C", 4)],
      [mark("A", 1), mark("C", 4)],
    ];
    for (const step of steps) {
      layer.write(root, step);
      expect(html()).toEqual(step);
    }
  });
});

describe("the HUD's beat", () => {
  const animation = (iterations: number) => ({
    state: "running",
    asked: 0,
    get playState() {
      this.asked++;
      return this.state;
    },
    currentTime: 0,
    effect: { getComputedTiming: () => ({ iterations }) },
    pause() {
      this.state = "paused";
    },
    cancel() {
      this.state = "idle";
    },
    cancelled: () => {},
    addEventListener(_: string, f: () => void) {
      this.cancelled = f;
    },
  });
  it("steps endless animations with the pictures and leaves the others to Chrome", () => {
    let start: (e: unknown) => void = () => {};
    const beat = new HudBeat({
      classList: { add() {} },
      addEventListener: (_: string, f: (e: unknown) => void) => void (start = f),
    } as unknown as Element);
    const ring = animation(Infinity),
      flash = animation(1);
    start({ target: { getAnimations: () => [ring, flash] } });
    beat.draw(500);
    expect([ring.state, ring.currentTime]).toEqual(["paused", 500]);
    expect([flash.state, flash.currentTime]).toEqual(["running", 0]);
    // Each answer would cost a pass over the page's styles.
    expect(ring.asked).toBe(0);
    // Its element is gone: Chrome has cancelled it.
    ring.cancelled();
    beat.draw(700);
    expect([ring.state, ring.currentTime]).toEqual(["idle", 500]);
  });
});

describe("a part of the HUD with bars", () => {
  const part = (html = "") => {
    const built: string[] = [],
      bars: { style: { width: string } }[] = [];
    let now = html;
    return {
      built,
      bars,
      root: {
        get innerHTML() {
          return now;
        },
        set innerHTML(to: string) {
          built.push((now = to));
          bars.length = 0;
          for (const [, width] of to.matchAll(/style="width:([\d.]+%)"/g)) bars.push({ style: { width } });
        },
        querySelectorAll: () => bars,
      },
    };
  };
  const flags = (a: number, b: number, owner = "") =>
    `<span class="${owner}">A<i style="width:${a}%"></i></span><span>B<i style="width:${b}%"></i></span>`;

  it("moves the bars of what stands, and builds again only what is new", () => {
    const { root, built, bars } = part();
    let shown = writeMarkup(root, undefined, flags(10, 20));
    shown = writeMarkup(root, shown, flags(31.37, 20));
    expect(built).toHaveLength(1);
    expect(bars.map((b) => b.style.width)).toEqual(["31.5%", "20%"]);
    // Less than it can show.
    expect(writeMarkup(root, shown, flags(31.6, 20.1))).toBe(shown);
    shown = writeMarkup(root, shown, flags(31.37, 20, "blue"));
    expect(built).toHaveLength(2);
    writeMarkup(root, shown, "<b>No bars</b>");
    expect(root.innerHTML).toBe("<b>No bars</b>");
  });
});
