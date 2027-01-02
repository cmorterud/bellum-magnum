import { expect, test } from "vitest";
import { MenuPicture, menuPictureMs, settleMs, StillPicture, withoutPicture } from "./still-picture";

const frames = (picture: StillPicture, from: number, count: number, looks: string, stopped = true) =>
  Array.from({ length: count }, (_, i) => picture.holds(from + i * 16, stopped, () => looks)).filter((held) => !held).length;

test("a battle that runs is always drawn", () => {
  expect(frames(new StillPicture(), 0, 50, "high", false)).toBe(50);
});

test("behind the pause page it is drawn twice more, and again at once on Resume", () => {
  const picture = new StillPicture();
  expect(frames(picture, 0, 500, "high")).toBe(2);
  expect(frames(picture, 8000, 1, "high", false)).toBe(1);
  expect(frames(picture, 9000, 500, "high")).toBe(2);
});

test("a new window size or graphics setting is drawn until it has settled, however slow the frames", () => {
  const picture = new StillPicture();
  frames(picture, 0, 10, "800x600");
  const drawn = frames(picture, 1000, 500, "1024x768");
  expect(drawn).toBe(Math.ceil(settleMs / 16));
  // A single frame longer than that still shows the change.
  expect(picture.holds(20_000, true, () => "1280x720")).toBe(false);
  expect(picture.holds(25_000, true, () => "1280x720")).toBe(true);
});

test("behind an online menu a picture is drawn now and then, and every one in the battle", () => {
  const picture = new MenuPicture(),
    drawn = (from: number, count: number, ms: number, menu: boolean) =>
      Array.from({ length: count }, (_, i) => picture.skips(from + i * ms, menu)).filter((skipped) => !skipped).length;
  expect(drawn(0, 60, 16, false)).toBe(60);
  // A second at 60 a second.
  const some = drawn(1000, 60, 16, true);
  expect(some).toBeGreaterThan(10);
  expect(some).toBeLessThanOrEqual(Math.ceil(1000 / menuPictureMs));
  // Where each picture takes 200 ms, two frames in three are the menu's.
  picture.skips(5000, false);
  expect(drawn(6000, 30, 200, true)).toBe(10);
  expect(drawn(20_000, 5, 16, false)).toBe(5);
});

test("only the drawing is left out of a frame", () => {
  const app = { autoRender: true };
  let during: boolean | undefined;
  withoutPicture(app, () => (during = app.autoRender));
  expect([during, app.autoRender]).toEqual([false, true]);
});
