import { describe, expect, it } from "vitest";
import { HudBeat } from "./hud-beat";
import { MarkLayer, setText } from "./hud-text";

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
