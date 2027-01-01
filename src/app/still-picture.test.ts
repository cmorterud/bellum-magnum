import { expect, test } from "vitest";
import { settleMs, StillPicture } from "./still-picture";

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
