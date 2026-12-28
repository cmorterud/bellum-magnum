import { expect, it } from "vitest";
import { Mat4, Vec3 } from "playcanvas";
import { DebrisField, debrisRules, debrisShade } from "./debris-field";
import { DebrisInstances, debrisInstanceBytes } from "./debris-view";
import { WeaponFx } from "./weapon-fx";
import { impactStyles } from "./impact-surface";

const flat = () => 0;
const settle = (field: DebrisField, seconds: number, ground: (x: number, z: number, y?: number) => number = flat, revision = 0) => {
  for (let t = 0; t < seconds; t += 1 / 30) field.advance(1 / 30, ground, revision);
};

it("leaves fallen pieces lying as litter, then fades them out", () => {
  const field = new DebrisField(50);
  field.spawn({ x: 0, y: 1, z: 0 }, "brick", 6, 3);
  settle(field, 4);
  expect(field.pieces).toHaveLength(6);
  expect(field.pieces.every((p) => p.resting && p.restedAt >= 0)).toBe(true);
  // Well past the old 2.6 s life, still whole.
  expect(field.pieces.every((p) => DebrisField.fade(p) === 1)).toBe(true);
  settle(field, debrisRules.litter + 1);
  expect(field.pieces).toHaveLength(0);
});

it("lets bullet chips go sooner than blast debris", () => {
  const field = new DebrisField(50);
  field.spawn({ x: 0, y: 1, z: 0 }, "stone", 3, 1, { litter: debrisRules.chipLitter });
  field.spawn({ x: 0, y: 1, z: 0 }, "stone", 3, 2);
  settle(field, debrisRules.chipLitter + 4);
  expect(field.pieces).toHaveLength(3);
});

it("makes room by retiring the oldest litter before anything still flying", () => {
  const field = new DebrisField(8);
  field.spawn({ x: 0, y: 1, z: 0 }, "earth", 4, 1);
  settle(field, 4);
  const oldLitter = new Set(field.pieces);
  field.spawn({ x: 5, y: 3, z: 0 }, "earth", 4, 2);
  expect(field.pieces).toHaveLength(8);
  field.spawn({ x: 9, y: 3, z: 0 }, "earth", 2, 3);
  expect(field.pieces).toHaveLength(8);
  // Two of the fallen pieces made way; every piece in the air survived.
  expect(field.pieces.filter((p) => oldLitter.has(p))).toHaveLength(2);
  expect(field.pieces.filter((p) => !p.resting)).toHaveLength(6);
});

it("only rechecks resting pieces when the ground changes, and drops them into a new crater", () => {
  const field = new DebrisField(10);
  field.spawn({ x: 0, y: 1, z: 0 }, "stone", 1, 4);
  settle(field, 4);
  let calls = 0;
  const counting = () => {
    calls++;
    return flat();
  };
  const revision = field.revision;
  field.advance(1 / 30, counting, 0);
  expect(calls).toBe(0);
  expect(field.revision).toBe(revision);
  // The ground falls away under it (revision 1): it falls again.
  settle(field, 1, () => -1, 1);
  expect(field.pieces[0].at.y).toBeLessThan(0);
});

it("asks only some fallen pieces a frame after a blast, and all of them in the end", () => {
  const field = new DebrisField(200);
  field.spawn({ x: 0, y: 1, z: 0 }, "stone", 200, 4);
  settle(field, 5);
  const asked: number[] = [];
  let calls = 0;
  const same = () => {
    calls++;
    return flat();
  };
  for (let frame = 0; frame < 5; frame++) {
    calls = 0;
    // A second blast while the first is still being worked through.
    field.advance(1 / 60, same, frame ? 2 : 1);
    asked.push(calls);
  }
  expect(asked).toEqual([60, 60, 60, 60, 20]);
  field.advance(1 / 60, same, 2);
  expect(calls).toBe(20);
});

it("throws chips back out of the struck face", () => {
  const field = new DebrisField(40);
  field.spawn({ x: 0, y: 1, z: 0 }, "brick", 20, 9, { toward: { x: -1, y: 0, z: 0 } });
  expect(field.pieces.every((p) => p.velocity.x <= 1e-9)).toBe(true);
});

it("writes one transform per piece, and sorts pieces into shades for instanced draws", () => {
  const field = new DebrisField(10);
  field.spawn({ x: 2, y: 3, z: 4 }, "chalk", 2, 5);
  const instances = new DebrisInstances(10);
  expect(instances.write(field.pieces)).toBe(2);
  const m = new Mat4();
  m.data.set(instances.data.subarray(0, 16));
  const centre = m.transformPoint(new Vec3());
  expect(centre.x).toBeCloseTo(2);
  expect(centre.y).toBeCloseTo(3);
  expect(centre.z).toBeCloseTo(4);
  expect(instances.data.length).toBe((10 * debrisInstanceBytes) / 4);
  // Two shades a kind, alternating, so a pile is two draws at most.
  expect(new Set(field.pieces.map(debrisShade))).toEqual(new Set(["chalk:0", "chalk:1"]));
  // A piece that has faded away writes nothing.
  field.pieces[0].age = 99;
  expect(instances.write(field.pieces)).toBe(1);
});

it("puffs a strike in the struck surface's colour, back toward the shooter, sparking off metal", () => {
  const state = {
    particles: [] as { vx: number; r: number }[],
    flashes: [] as unknown[],
    nextParticle: 0,
    options: { quality: "high" },
    stats: { shots: 0, impacts: 0, peakParticles: 0, peakFlashQuads: 0 },
  };
  const fx = Object.assign(Object.create(WeaponFx.prototype), state) as Pick<WeaponFx, "impact"> & typeof state;
  fx.impact({ x: 0, y: 1, z: 0 }, "chalk", { x: -5, y: 0, z: 0 }, 1);
  expect(fx.particles).toHaveLength(impactStyles.chalk.puffs);
  expect(fx.particles.every((p) => p.vx < 0.5)).toBe(true);
  expect(fx.particles[0].r).toBeGreaterThan(0.7);
  expect(fx.flashes).toHaveLength(0);
  fx.impact({ x: 0, y: 1, z: 0 }, "metal", { x: 0, y: 0, z: 5 }, 2);
  expect(fx.flashes).toHaveLength(1);
  expect(fx.stats.impacts).toBe(2);
});

it("draws a piece that lies still from where it lay, and works it out again once it moves", () => {
  const field = new DebrisField(60),
    kept = new DebrisInstances(60),
    fresh = new DebrisInstances(60);
  let depth = 0,
    lying = 0;
  // Pieces fall, lie, drop into a crater dug under them, and fade away.
  for (let i = 0; i < 1500; i++) {
    if (i % 300 === 0) field.spawn({ x: i / 300, y: 2, z: 0 }, i % 600 ? "wood" : "earth", 12, i, { litter: 20 });
    if (i === 700) depth = 1;
    field.advance(1 / 30, () => -depth, depth);
    const count = kept.write(field.pieces);
    expect(fresh.write(field.pieces.map((p) => ({ ...p, lying: undefined })))).toBe(count);
    expect(kept.data.slice(0, count * 16)).toEqual(fresh.data.slice(0, count * 16));
    lying += field.pieces.filter((p) => p.lying).length;
  }
  expect(lying).toBeGreaterThan(5000);
});
