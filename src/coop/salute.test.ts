import { expect, it } from "vitest";
import { CoopVoices } from "./salute";
import type { Seat } from "./protocol";

it("times each voice to the rendered gesture and emits it once", () => {
  const voices = new CoopVoices(),
    heard: Seat[] = [];
  const play = (seat: Seat) => heard.push(seat);
  voices.step(101, [100, 102], play);
  expect(heard).toEqual([]);
  voices.step(103, [100, 102], play);
  expect(heard).toEqual([0]);
  voices.step(105, [100, 102], play);
  voices.step(108, [100, 102], play);
  expect(heard).toEqual([0, 1]);
});

it("discards stale or silent cues and starts clean after a rejoin or rematch", () => {
  const voices = new CoopVoices(),
    heard: Seat[] = [];
  const play = (seat: Seat) => heard.push(seat);
  voices.reset([100, -1]);
  voices.step(104, [100, -1], play);
  voices.step(132, [100, 110], play);
  voices.step(245, [241, 110]);
  voices.step(246, [241, 110], play);
  expect(heard).toEqual([]);
  voices.reset([-1, -1]);
  voices.step(8, [5, -1], play);
  expect(heard).toEqual([0]);
});

it("still calls a salute that reaches a laggy screen while the gesture is drawn", () => {
  const voices = new CoopVoices(),
    heard: Seat[] = [];
  voices.step(118, [100], (seat) => heard.push(seat));
  expect(heard).toEqual([0]);
});
