import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { hudSample, paintHudSample, sampleFrames } from "./hud-sample";

// Just enough of a page: elements that can be put somewhere and taken out again.
class Node {
  children: Node[] = [];
  parent?: Node;
  hidden = true;
  className = "";
  innerHTML = "";
  setAttribute() {}
  append(child: Node) {
    child.remove();
    child.parent = this;
    this.children.push(child);
  }
  remove() {
    if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this);
    this.parent = undefined;
  }
  replaceWith(other: Node) {
    const { parent } = this;
    if (!parent) return;
    other.remove();
    parent.children[parent.children.indexOf(this)] = other;
    other.parent = parent;
    this.parent = undefined;
  }
}
function page(hidden = false) {
  const body = new Node(),
    hud = new Node(),
    corner = new Node(),
    after = new Node();
  hud.append(corner);
  hud.append(after);
  vi.stubGlobal("document", { hidden, createElement: () => new Node(), createComment: () => new Node() });
  return { body, hud, corner, after, root: body as unknown as HTMLElement, place: corner as unknown as HTMLElement };
}

afterEach(() => vi.unstubAllGlobals());

describe("the HUD's paint made ready behind the loading cover", () => {
  it("uses only styles the HUD has", () => {
    const css = readFileSync(new URL("./style.css", import.meta.url), "utf8"),
      // These only choose what a mark says, or are the plain state.
      plain = new Set(["open", "defend", "attack"]);
    const used = [...hudSample.matchAll(/class="([^"]+)"/g)].flatMap((m) => m[1].split(" "));
    expect(used.length).toBeGreaterThan(20);
    for (const name of new Set(used)) if (!plain.has(name)) expect(css, name).toMatch(new RegExp(`\\.${name}\\b`));
    expect(hudSample).not.toMatch(/\sid=/);
  });
  it("shows the minimap in it, and puts it back where it was", async () => {
    const { body, hud, corner, after, root, place } = page();
    vi.stubGlobal("requestAnimationFrame", (done: () => void) => setTimeout(done, 0));
    let drawn = 0;
    await paintHudSample(root, {
      place,
      draw() {
        drawn++;
        expect(corner.hidden).toBe(false);
        expect(corner.parent?.className).toBe("hud-sample");
      },
    });
    expect(drawn).toBe(sampleFrames);
    expect(body.children).toEqual([]);
    expect(hud.children).toEqual([corner, after]);
    expect(corner.hidden).toBe(true);
  });
  it("puts it back when drawing it fails, and when the frames stop coming", async () => {
    const { body, hud, corner, after, root, place } = page();
    vi.stubGlobal("requestAnimationFrame", () => 0);
    await expect(
      paintHudSample(root, {
        place,
        draw() {
          throw Error("no canvas");
        },
      }),
    ).rejects.toThrow("no canvas");
    expect(hud.children).toEqual([corner, after]);
    await paintHudSample(root, { place, draw() {} });
    expect(hud.children).toEqual([corner, after]);
    expect(body.children).toEqual([]);
  });
  it("does nothing in a hidden tab", async () => {
    const { body, root } = page(true);
    await paintHudSample(root);
    expect(body.children).toEqual([]);
  });
});
