import assert from "node:assert/strict";
import test from "node:test";
import { change, contrast, expectedFiles, faultOf } from "./media-check.mjs";

const flat = (tone) => Buffer.alloc(200, tone);
const scene = (shift = 0) => Buffer.from(Array.from({ length: 200 }, (_, i) => 60 + ((i * 7 + shift) % 90)));
const picture = { size: [1920, 1080] },
  clip = { size: [960, 540], frames: 4, most: 900_000 };

test("a good picture and a good clip pass", () => {
  assert.equal(faultOf({ size: [1920, 1080], frames: [scene()] }, picture, 1), undefined);
  assert.equal(faultOf({ size: [960, 540], frames: [0, 9, 18, 27].map(scene) }, clip, 1), undefined);
});

test("a blank, small, short, frozen or heavy file is turned away", () => {
  assert.equal(contrast(flat(12)), 0);
  assert.match(faultOf({ size: [1920, 1080], frames: [flat(0)] }, picture, 1), /next to nothing/);
  assert.match(faultOf({ size: [1280, 720], frames: [scene()] }, picture, 1), /not 1920x1080/);
  assert.match(faultOf({ size: [960, 540], frames: [scene(), scene(9)] }, clip, 1), /2 of 4 frames/);
  assert.match(faultOf({ size: [960, 540], frames: Array(4).fill(scene()) }, clip, 1), /stands still/);
  assert.match(faultOf({ size: [960, 540], frames: [0, 9, 18, 27].map(scene) }, clip, 900_000), /over 900000/);
});

test("a retake is compared frame by frame with the film it replaces", () => {
  const film = (...shifts) => ({ size: [960, 540], frames: shifts.map(scene) });
  assert.equal(change(film(0, 9), film(0, 9)), 0);
  assert.ok(change(film(0, 9), film(0, 30)) > 1);
  assert.equal(change(film(0), film(0, 9)), Infinity);
});

test("the README's GIF belongs to a clip only when asked for", () => {
  const files = (...args) => expectedFiles(...args).map((f) => f.file);
  assert.deepEqual(files("gas"), ["public/clips/gas.mp4", "public/clips/gas.jpg"]);
  assert.deepEqual(files("gameplay", { readme: true }), [
    "public/clips/gameplay.mp4",
    "public/clips/gameplay.jpg",
    "docs/media/gameplay.gif",
  ]);
  assert.deepEqual(files("mission-airship"), ["public/previews/mission-airship.jpg", "public/covers/mission-airship.webp"]);
  assert.throws(() => expectedFiles("nowhere"), /Nothing is filmed/);
});
