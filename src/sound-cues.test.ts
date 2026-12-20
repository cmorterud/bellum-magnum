import { expect, it } from "vitest";
import { SoundCues, soundCueRules } from "./sound-cues";

const ear = { x: 0, z: 0 };

it("shows nothing unless switched on", () => {
  const cues = new SoundCues();
  cues.hear("shell", { x: 0, z: -10 }, ear, 0);
  expect(cues.html(ear, 0, 10)).toBe("");
});

it("marks shells and gunfire in range, turned toward where they came from, and lets them fade", () => {
  const cues = new SoundCues();
  cues.enabled = true;
  // Straight ahead (-z) while looking ahead: no turn.
  cues.hear("shell", { x: 0, z: -20 }, ear, 0);
  expect(cues.html(ear, 0, 10)).toContain("--turn:0.000rad");
  expect(cues.html(ear, 0, 10)).toContain("SHELL");
  // Off to the right (+x) reads a quarter turn clockwise.
  cues.hear("gunfire", { x: 15, z: 0 }, ear, 0);
  expect(cues.html(ear, 0, 10)).toContain(`--turn:${(Math.PI / 2).toFixed(3)}rad`);
  // Too far to matter.
  cues.hear("shell", { x: 0, z: soundCueRules.shellRange + 5 }, ear, 0);
  cues.hear("gunfire", { x: -soundCueRules.gunfireRange - 5, z: 0 }, ear, 0);
  expect(cues.html(ear, 0, 10).match(/sound-cue /g)).toHaveLength(2);
  expect(cues.html(ear, 0, soundCueRules.shellMs + 1)).toBe("");
});

it("merges repeats from the same direction instead of stacking them", () => {
  const cues = new SoundCues();
  cues.enabled = true;
  for (let i = 0; i < 10; i++) cues.hear("gunfire", { x: 0.2 * i, z: -20 }, ear, i * 50);
  expect(cues.html(ear, 0, 600).match(/sound-cue /g)).toHaveLength(1);
  cues.hear("nearMiss", { x: 0, z: 200 }, ear, 600);
  expect(cues.html(ear, 0, 650)).toContain("NEAR MISS");
});
