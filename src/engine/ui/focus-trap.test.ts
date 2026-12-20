import { expect, it } from "vitest";
import { tabStops, wrapTab } from "./focus-trap";

// Minimal stand-ins for the DOM (the suite runs in Node).
type Fake = {
  tabIndex: number;
  type?: string;
  name?: string;
  checked?: boolean;
  hidden?: boolean;
  focused?: boolean;
  closest(selector: string): unknown;
  getClientRects(): { length: number };
  focus(): void;
};
const control = (props: Partial<Fake> = {}): Fake => {
  const c: Fake = {
    tabIndex: 0,
    ...props,
    closest: () => (c.hidden ? c : null),
    getClientRects: () => ({ length: c.hidden ? 0 : 1 }),
    focus: () => {
      c.focused = true;
    },
  };
  return c;
};
const root = (items: Fake[]) =>
  ({ querySelectorAll: () => items, contains: (e: unknown) => items.includes(e as Fake) }) as unknown as HTMLElement;
const tab = (shiftKey = false) => {
  const e = { key: "Tab", shiftKey, prevented: false, preventDefault: () => (e.prevented = true) };
  return e;
};

it("stops once per radio group, skips hidden and untabbable controls", () => {
  const a = control(),
    r1 = control({ type: "radio", name: "side" }),
    r2 = control({ type: "radio", name: "side", checked: true }),
    gone = control({ hidden: true }),
    off = control({ tabIndex: -1 }),
    b = control();
  expect(tabStops(root([a, r1, r2, gone, off, b]))).toEqual([a, r2, b]);
  expect(tabStops(root([r1, control({ type: "radio", name: "side" })]))).toEqual([r1]);
});

it("wraps Tab from the last control to the first and Shift+Tab back, and pulls stray focus inside", () => {
  const a = control(),
    b = control(),
    c = control(),
    r = root([a, b, c]);
  let e = tab();
  expect(wrapTab(r, e, c as unknown as Element)).toBe(true);
  expect(e.prevented && a.focused).toBe(true);
  e = tab(true);
  expect(wrapTab(r, e, a as unknown as Element)).toBe(true);
  expect(c.focused).toBe(true);
  // In the middle the browser moves focus itself.
  e = tab();
  expect(wrapTab(r, e, b as unknown as Element)).toBe(false);
  expect(e.prevented).toBe(false);
  // Focus outside the layer comes back to its first control.
  const outside = control(),
    first = control(),
    e2 = tab();
  expect(wrapTab(root([first]), e2, outside as unknown as Element)).toBe(true);
  expect(first.focused).toBe(true);
  // Other keys pass through.
  expect(wrapTab(r, { key: "Enter", shiftKey: false, preventDefault: () => {} }, a as unknown as Element)).toBe(false);
});
