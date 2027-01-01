import { describe, expect, it } from "vitest";
import { cloakLink } from "./cloak-geometry";
import { cloakLooks } from "./cloak-look";
import { cloakChain, moveCloak, newCloak, type CloakState, type CloakSurroundings } from "./cloak-motion";

const link = cloakLink(cloakLooks.british);
/** A man facing -z, his upper body at (x, y, z), bent forward by `pitch` radians. */
const body = (x = 0, y = 1.02, z = 0, pitch = 0) => {
  const c = Math.cos(pitch),
    s = Math.sin(pitch);
  // Columns: right, up, back.
  return new Float32Array([1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0, x, y, z, 1]);
};
const still: CloakSurroundings = { windX: 0, windZ: 0, ground: 0 };
const run = (c: CloakState, seconds: number, at: (t: number) => Float32Array, s = still, dt = 1 / 60) => {
  for (let t = 0; t < seconds; t += dt) moveCloak(c, at(t), link, s, dt);
};
const point = (c: CloakState, i: number, k: number) => c.at.subarray(i * 9 + k * 3, i * 9 + k * 3 + 3);
const lengths = (c: CloakState) =>
  [0, 1].flatMap((i) => [1, 2].map((k) => Math.hypot(...[0, 1, 2].map((a) => point(c, i, k)[a] - point(c, i, k - 1)[a]))));

describe("trench cloak motion", () => {
  it("hangs down a standing man's back", () => {
    const c = newCloak();
    run(c, 3, () => body());
    for (const i of [0, 1]) {
      const hem = point(c, i, 2);
      expect(hem[1]).toBeLessThan(1.02 + cloakChain.top - link * 2.8);
      expect(hem[2]).toBeGreaterThan(0.15);
      expect(hem[2]).toBeLessThan(0.45);
    }
  });

  it("is hung afresh when a leg is nowhere for a moment", () => {
    const c = newCloak(),
      lost = { ...still, legs: new Float32Array(18).fill(NaN) };
    run(c, 1, () => body());
    run(c, 0.1, () => body(), lost);
    expect([...c.at].every(Number.isFinite)).toBe(true);
    run(c, 1, () => body());
    expect(point(c, 0, 2)[1]).toBeLessThan(1.02 + cloakChain.top - link * 2.8);
  });

  it("streams behind him at a run, and no higher than heavy cloth would", () => {
    const c = newCloak(1),
      end = body(0, 1.02, -12);
    run(c, 2, (t) => body(0, 1.02, -6 * t));
    const hem = point(c, 0, 2),
      behind = hem[2] - (c.z + cloakChain.back);
    expect(behind).toBeGreaterThan(0.25);
    expect(hem[1]).toBeLessThan(end[13] + cloakChain.top - link * 1.3);
  });

  it("never stands up over his head in a gale at his face", () => {
    const c = newCloak(2),
      gale = { ...still, windZ: 9 };
    run(c, 4, () => body(0, 1.02, 0, 0.35), gale);
    for (const i of [0, 1]) for (const k of [1, 2]) expect(point(c, i, k)[1]).toBeLessThan(1.02 + cloakChain.top);
  });

  it("keeps its length and stays above the ground, at 144 and at 20 frames a second", () => {
    for (const dt of [1 / 144, 1 / 20]) {
      const c = newCloak(3);
      run(c, 3, (t) => body(Math.sin(t * 3), 0.55 + 0.4 * Math.cos(t * 2), -4 * t, 0.3), still, dt);
      for (const l of lengths(c)) {
        expect(l).toBeGreaterThan(link * 0.6);
        expect(l).toBeLessThan(link * 1.35);
      }
      for (const i of [0, 1]) for (const k of [0, 1, 2]) expect(point(c, i, k)[1]).toBeGreaterThanOrEqual(0.024);
    }
  });

  it("lies along the back of a man gone to ground, not over his head", () => {
    const c = newCloak(4);
    run(c, 1, () => body());
    run(c, 2, () => body(0, 0.2, 0, Math.PI / 2 - 0.05), { ...still, groundAt: () => 0 });
    // His head is toward -z now; the hem lies toward his feet.
    for (const i of [0, 1]) {
      expect(point(c, i, 2)[2]).toBeGreaterThan(point(c, i, 0)[2] + link);
      expect(point(c, i, 2)[1]).toBeLessThan(0.7);
    }
  });

  it("hangs afresh after a respawn across the map", () => {
    const c = newCloak(5);
    run(c, 1, () => body());
    moveCloak(c, body(80, 1.02, 40), link, still, 1 / 60);
    for (const i of [0, 1]) for (const k of [0, 1, 2]) expect(Math.abs(point(c, i, k)[0] - 80)).toBeLessThan(0.6);
    expect([...c.speed].every((v) => Math.abs(v) < 3)).toBe(true);
  });
});
