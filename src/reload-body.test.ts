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
