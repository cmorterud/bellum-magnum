import { expect, it, vi } from "vitest";
import { quietHidden, rememberSize } from "./quiet-page";

it("tells the page that something is hidden only when that is news", () => {
  const told = vi.fn();
  class Thing {
    private is: unknown = false;
    get hidden() {
      return this.is;
    }
    set hidden(on: unknown) {
      told(on);
      this.is = on;
    }
  }
  quietHidden(Thing.prototype);
  const thing = new Thing();
  for (const on of [false, true, true, false, false, "until-found"]) thing.hidden = on;
  expect(told.mock.calls.flat()).toEqual([true, false, "until-found"]);
  expect(thing.hidden).toBe("until-found");
});

it("asks for the window's size once, until it changes", () => {
  let height = 800;
  const asked = vi.fn(() => height),
    page = Object.assign(new EventTarget(), { visualViewport: new EventTarget() });
  Object.defineProperty(page, "innerHeight", { configurable: true, get: asked });
  rememberSize(page as unknown as Window & typeof globalThis);
  const size = () => (page as unknown as Window).innerHeight;
  expect([size(), size(), size()]).toEqual([800, 800, 800]);
  expect(asked).toHaveBeenCalledOnce();
  height = 400;
  page.dispatchEvent(new Event("resize"));
  expect(size()).toBe(400);
  height = 300;
  page.visualViewport.dispatchEvent(new Event("resize"));
  expect(size()).toBe(300);
});
