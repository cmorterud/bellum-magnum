import { expect, test } from "vitest";
import { BarWatch } from "./held-view";

const full = { width: 1710, height: 828 },
  under = { width: 1710, height: 781 };

test("the page keeps its size while the bar that comes with the mouse is up", () => {
  const watch = new BarWatch(full);
  watch.mouseTaken(5000);
  expect(watch.resized(under, 5005)).toBe(true);
  expect(watch.held).toEqual(full);
  expect(watch.resized(full, 12_700)).toBe(true);
  expect(watch.held).toBeUndefined();
});

test("a window that somebody makes smaller is believed, whether or not the bar is up", () => {
  const watch = new BarWatch(full);
  expect(watch.resized(under, 5005)).toBe(false);
  expect(watch.resized(full, 6000)).toBe(false);
  watch.mouseTaken(9000);
  expect(watch.resized({ width: 1400, height: 781 }, 9005)).toBe(false);
  expect(watch.resized({ width: 1400, height: 500 }, 9010)).toBe(false);
  expect(watch.held).toBeUndefined();
  watch.mouseTaken(20_000);
  watch.resized({ width: 1400, height: 453 }, 20_010);
  expect(watch.held).toEqual({ width: 1400, height: 500 });
  expect(watch.resized({ width: 1200, height: 453 }, 21_000)).toBe(false);
  expect(watch.held).toBeUndefined();
});

test("a bar that never goes is taken for the window's own size", () => {
  const watch = new BarWatch(full);
  watch.mouseTaken(0);
  watch.resized(under, 5);
  watch.giveUp();
  expect(watch.resized(under, 30_005)).toBe(false);
  expect(watch.resized(full, 40_000)).toBe(false);
});
