import * as pc from "playcanvas";
import { expect, it } from "vitest";
import { modelScene } from "../tools/model-scene";
import { weaponProfile } from "./weapons";
import { weaponStats } from "./weapon-stats";

const weaponIds = weaponStats.map((w) => w.name);

it.each([
  ["british", "Lewis"],
  ["german", "08/15"],
  ["french", "Chauchat"],
] as const)("a %s machine gunner is seen to take the old feed off and put a full one on", (army, name) => {
  const { r, p, destroy } = modelScene(army, 0, { weapon: "machineGun", weaponId: weaponIds.find((id) => id.includes(name))! }),
    rig = r.soldiers[0];
  try {
    const ticks = weaponProfile(p).reloadTicks,
      seat = rig.magazine.getLocalPosition().clone(),
      hand = () => rig.arms[1].elbow.getWorldTransform().transformPoint(new pc.Vec3(0, -0.27, 0)),
      places: pc.Vec3[] = [];
    r.animateSoldier(p, 0, 0, 1 / 30, 100);
    p.reloadAt = 101 + ticks;
    p.ammo = 0;
    let gap = 0;
    for (let i = 1; i < ticks; i++) {
      r.animateSoldier(p, 0, 0, 1 / 30, 100 + i);
      const t = i / ticks;
      places.push(hand());
      const magazine = rig.magazine.getPosition();
      if (t > 0.3 && t < 0.55) gap = Math.max(gap, magazine.distance(hand()));
    }
    // His hand goes a good way, and the magazine with it.
    const far = Math.max(...places.map((q) => q.distance(places[0])));
    expect(far).toBeGreaterThan(0.3);
    expect(gap).toBeLessThan(0.35);
    p.reloadAt = 0;
    r.animateSoldier(p, 0, 0, 1 / 30, 200 + ticks);
    expect(rig.magazine.getLocalPosition().distance(seat)).toBeLessThan(1e-4);
  } finally {
    destroy();
  }
});

// Where his right or left hand is from his hips, over a whole reload.
function handsThrough(army: "british" | "german" | "french", weapon: "serviceRifle" | "rifle" | "smg", weaponId: string, side: 0 | 1) {
  const { r, p, destroy } = modelScene(army, 0, { weapon, weaponId }),
    rig = r.soldiers[0];
  try {
    const ticks = weaponProfile(p).reloadTicks,
      hips = new pc.Mat4(),
      hand = () =>
        hips
          .copy(rig.hips.getWorldTransform())
          .invert()
          .transformPoint(rig.arms[side].elbow.getWorldTransform().transformPoint(new pc.Vec3(0, -0.36, 0)));
    for (let i = 0; i < 30; i++) r.animateSoldier(p, 0, 0, 1 / 30, 60 + i);
    const bowed: number[] = [],
      hands = [hand()],
      upright = rig.upper.up.y;
    p.reloadAt = 90 + ticks;
    p.ammo = 0;
    let jump = 0;
    const gun = rig.rifle.getLocalPosition().clone();
    for (let i = 1; i <= ticks + 12; i++) {
      if (i === ticks) p.reloadAt = 0;
      r.animateSoldier(p, 0, 0, 1 / 30, 90 + i);
      hands.push(hand());
      bowed.push(rig.upper.up.y);
      jump = Math.max(jump, gun.distance(rig.rifle.getLocalPosition()));
      gun.copy(rig.rifle.getLocalPosition());
    }
    return { low: Math.min(...hands.map((h) => h.y)), high: Math.max(...hands.map((h) => h.y)), bow: upright - Math.min(...bowed), jump };
  } finally {
    destroy();
  }
}

it.each([
  ["british", "serviceRifle", "SMLE Mk III", 1],
  ["german", "serviceRifle", "Gewehr 98", 1],
  ["french", "serviceRifle", "Berthier Mle 1916", 1],
  ["british", "rifle", "Farquhar-Hill", 1],
  ["german", "smg", "MP 18", 0],
] as const)("a %s %s (%s) is loaded from the pouch at his hip, his back bent over it", (army, weapon, id, side) => {
  expect(weaponIds).toContain(id);
  const { low, high, bow, jump } = handsThrough(army, weapon, id, side);
  expect(low).toBeLessThan(0.12);
  expect(high - low).toBeGreaterThan(0.3);
  expect(bow).toBeGreaterThan(0.03);
  // The gun is never snatched from one place to another.
  expect(jump).toBeLessThan(0.09);
});
