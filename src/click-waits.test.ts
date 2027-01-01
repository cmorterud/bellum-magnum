import { expect, test } from "vitest";
import { type ClickPlace, ClickWaits } from "./click-waits";

function at(place: ClickPlace) {
  const waits = new ClickWaits();
  waits.place = () => place;
  return waits;
}
const entry = (startTime: number, duration: number, interactionId = 1) => ({ startTime, duration, interactionId });

test("counts clicks, the slow ones and the very slow ones, once each", () => {
  const waits = at("menu");
  waits.press(100, "pause-tab-kit");
  waits.timed(entry(100, 80));
  waits.press(1000, "pause-tab-match");
  // The button going down and the click are one press, and the longer of them is its wait.
  waits.timed(entry(950, 320));
  waits.timed(entry(1000, 712));
  waits.press(3000, "primary");
  waits.timed(entry(3000, 240));
  expect(waits.take(5000)).toEqual({ text: "menu: pause-tab-match", n: [0, 0, 0, 3, 2, 1, 712, -1] });
  expect(waits.take(6000)).toBeUndefined();
});

test("leaves out what is pressed in the battle, and movements that are no press", () => {
  const waits = at("battle");
  waits.press(100, "page");
  waits.timed(entry(100, 900));
  waits.timed({ startTime: 100, duration: 900 });
  expect(waits.take(2000, true)).toBeUndefined();
});

test("says whether the last click before he left was slow", () => {
  const waits = at("site");
  const first = waits.press(0, "hero-deploy")!;
  waits.answered(first);
  waits.timed(entry(0, 400));
  const second = waits.press(2000, "verdun")!;
  waits.answered(second);
  expect(waits.take(3000, true)!.n.at(-1)).toBe(0);
  // Long after it, his leaving has nothing to do with it.
  expect(waits.take(60_000, true)).toBeUndefined();
});

test("a page closed while it hung counts as slow, though no browser timed that click", () => {
  const waits = at("site");
  waits.press(1000, "hero-deploy");
  expect(waits.take(4000, true)).toEqual({ text: "site: hero-deploy", n: [1, 1, 1, 0, 0, 0, 3000, 1] });
});

test("a click on a label and the one it makes on its box are one", () => {
  const waits = at("site");
  waits.press(1000, "railhead");
  waits.press(1002, "map");
  expect(waits.take(1100)!.n[0]).toBe(1);
});
