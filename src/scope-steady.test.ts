import { describe, expect, it } from "vitest";
import { ScopeSteady, steadyRules, type SteadyInput } from "./scope-steady";
import { reticleFor } from "./app/scope-sight";

const base: SteadyInput = { scoped: true, stance: "standing", moving: false, hold: false, sinceShot: 99, wound: 0 };
// Runs `seconds` at 60 fps and returns the widest wander from its own centre
// over the last half, in radians.
function run(s: ScopeSteady, seconds: number, input: Partial<SteadyInput> = {}) {
  let yaw = 0,
    pitch = 0;
  const seen: [number, number][] = [];
  const frames = Math.round(seconds * 60);
  for (let i = 0; i < frames; i++) {
    const f = s.step(1 / 60, { ...base, ...input });
    yaw += f.yaw;
    pitch += f.pitch;
    if (i > frames / 2) seen.push([yaw, pitch]);
  }
  const cx = seen.reduce((a, p) => a + p[0], 0) / Math.max(1, seen.length),
    cy = seen.reduce((a, p) => a + p[1], 0) / Math.max(1, seen.length);
  return Math.max(0, ...seen.map(([x, y]) => Math.hypot(x - cx, y - cy)));
}

describe("scope steadying", () => {
  it("wanders most standing, less crouched, rested and prone", () => {
    const reach = (stance: SteadyInput["stance"]) => run(new ScopeSteady(), 8, { stance });
    const standing = reach("standing"),
      crouched = reach("crouched"),
      rested = reach("rested"),
      prone = reach("prone");
    expect(standing).toBeGreaterThan(steadyRules.sway * 0.5);
    expect(standing).toBeLessThan(steadyRules.sway * 1.5);
    expect(crouched).toBeLessThan(standing * 0.75);
    expect(rested).toBeLessThan(crouched * 0.6);
    expect(prone).toBeLessThan(rested);
  });

  it("holds the breath on the key: steady, then shaking, then a forced gasp", () => {
    const s = new ScopeSteady();
    run(s, 3);
    const cues: string[] = [];
    let first = s.step(1 / 60, { ...base, hold: true });
    if (first.cue) cues.push(first.cue);
    expect(s.holding).toBe(true);
    const steady = run(s, 2, { hold: true });
    expect(steady).toBeLessThan(steadyRules.sway * 0.3);
    expect(s.steadiness).toBeGreaterThan(0.9);
    // Past the breath the arms shake, and at last the breath is let go.
    for (let i = 0; i < 60 * 6; i++) {
      const f = s.step(1 / 60, { ...base, hold: true });
      if (f.cue) cues.push(f.cue);
    }
    expect(cues).toEqual(["inhale", "gasp"]);
    expect(s.holding).toBe(false);
    // Still holding the key: no new breath until it is let go and the lungs refill.
    first = s.step(1 / 60, { ...base, hold: true });
    expect(first.cue).toBeUndefined();
    // Let go and pressed again once the lungs have refilled: a new breath.
    run(s, 2);
    expect(s.step(1 / 60, { ...base, hold: true }).cue).toBe("inhale");
    // Straight after a spent breath there is not enough air for another.
    const spent = new ScopeSteady();
    spent.step(1 / 60, { ...base, hold: true });
    for (let i = 0; i < 60 * 6.2; i++) spent.step(1 / 60, { ...base, hold: true });
    spent.step(1 / 60, base);
    expect(spent.step(1 / 60, { ...base, hold: true }).cue).toBeUndefined();
  });

  it("lets the breath out when the key is released and adds nothing off the sights", () => {
    const s = new ScopeSteady();
    run(s, 1);
    s.step(1 / 60, { ...base, hold: true });
    expect(s.step(1 / 60, { ...base, hold: false }).cue).toBe("exhale");
    const off = s.step(1 / 60, { ...base, scoped: false });
    expect(off.yaw).toBe(0);
    expect(off.pitch).toBe(0);
  });

  it("each army looks through its own reticle", () => {
    expect(reticleFor("british")).toBe("post-and-hair");
    expect(reticleFor("anzac")).toBe("post-and-hair");
    expect(reticleFor("german")).toBe("post-and-bars");
    expect(reticleFor("ottoman")).toBe("post-and-bars");
    expect(reticleFor("french")).toBe("crosshair-post");
  });
});
