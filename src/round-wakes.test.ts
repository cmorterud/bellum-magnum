import { expect, it } from "vitest";
import { FxQuads } from "./engine/render/fx-quads";
import { RoundWakes, wakeCap, wakeId, wakeLooks, type Streak } from "./round-wakes";

const still = { x: 0, z: 0 },
  shade = { x: 1, y: 1, z: 1 },
  eye = { x: 0, y: 2, z: 20 };
const round = (over: Partial<Streak> = {}): Streak => ({
  x: 0,
  y: 2,
  z: 0,
  dx: 1,
  dy: 0,
  dz: 0,
  length: 3,
  kind: "tracer",
  id: wakeId.round(7),
  speed: 100,
  flown: 1000,
  ...over,
});
function draw(w: RoundWakes, from = eye) {
  const quads = new FxQuads(400);
  quads.begin([from.x, from.y, from.z], [1, 0, 0], [0, 1, 0]);
  w.write(quads, from, shade);
  return { quads, count: quads.end() };
}
const span = (quads: FxQuads) => quads.positions[3] - quads.positions[0];

it("trails a wake as long as the air stays marked, and never back past the muzzle", () => {
  const w = new RoundWakes();
  w.advance(1 / 60, [round()], still);
  expect(span(draw(w).quads)).toBeCloseTo(100 * wakeLooks.tracer.life, 3);
  const fresh = new RoundWakes();
  fresh.advance(1 / 60, [round({ flown: 6 })], still);
  expect(span(draw(fresh).quads)).toBeCloseTo(6, 3);
});

it("hangs for a moment after the round has gone, then clears", () => {
  const w = new RoundWakes();
  w.advance(1 / 60, [round()], still);
  w.advance(0.4, [], still);
  expect(draw(w).count).toBe(1);
  w.advance(0.5, [], still);
  expect(draw(w).count).toBe(0);
  expect(w.size).toBe(0);
});

it("runs the wake on to where the round struck", () => {
  const w = new RoundWakes();
  w.advance(1 / 60, [round()], still);
  w.end(wakeId.round(7), { x: 2, y: 2, z: 0 });
  expect(draw(w).quads.positions[3]).toBeCloseTo(2, 3);
  // Not to somewhere it can't have got to in a frame.
  w.end(wakeId.round(7), { x: 80, y: 2, z: 0 });
  expect(draw(w).quads.positions[3]).toBeCloseTo(2, 3);
});

it("fades a wake that passes right by the eye, so it never crosses the screen as a beam", () => {
  const strength = (z: number) => {
    const w = new RoundWakes();
    w.advance(1 / 60, [round({ x: 30 })], still);
    return draw(w, { x: 0, y: 2, z }).quads.colors[7];
  };
  expect(strength(0.3)).toBeLessThan(strength(6) / 4);
});

it("keeps to its limit however many rounds are in the air", () => {
  const w = new RoundWakes();
  w.advance(
    1 / 60,
    Array.from({ length: wakeCap + 50 }, (_, i) => round({ id: wakeId.round(i) })),
    still,
  );
  expect(w.size).toBe(wakeCap);
});

it("bends a bomb's smoke along the way it flew", () => {
  const w = new RoundWakes();
  for (let i = 0; i < 20; i++) {
    w.trail(1, { x: i * 0.5, y: 2 + Math.sin(i / 6) * 2, z: 0 });
    w.advance(1 / 60, [], still);
  }
  expect(draw(w).count).toBeGreaterThan(5);
  w.advance(2, [], still);
  expect(draw(w).count).toBe(0);
});
