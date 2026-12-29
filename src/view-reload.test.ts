import * as pc from "playcanvas";
import { describe, expect, it } from "vitest";
import { modelScene } from "../tools/model-scene";
import { idle } from "./command";
import { factions } from "./loadouts";
import { poseMounted, type MountedParts } from "./render/mounted-gun";
import { coverAt, crankAt, fieldGunLoading, mountedReloads, poseAt, viewReloadPlan } from "./view-reload";
import { weaponDesign } from "./weapon-design";
import { weaponStats } from "./weapon-stats";
import { weaponProfile, type WeaponKind } from "./weapons";

const kinds: Record<string, WeaponKind> = {
  pistol: "pistol",
  machineGun: "machineGun",
  shotgun: "shotgun",
  submachineGun: "smg",
  semiAuto: "rifle",
};
const trainers = (["machineGun", "pistol", "rifle"] as const).map((weapon) => ({ weaponId: `training ${weapon}`, weapon }));
const carried = weaponStats
  .filter((w) => w.role !== "emplaced")
  .map((w) => ({ weaponId: w.name, weapon: kinds[w.role] ?? ("serviceRifle" as WeaponKind) }));

describe("reloads the player can see", () => {
  it("gives every weapon that is carried a clip plan or a view plan", () => {
    const bare = carried.filter((w) => {
      const design = weaponDesign(w);
      return !design?.clip && !viewReloadPlan(design);
    });
    expect(bare).toEqual([]);
    for (const faction of Object.values(factions)) {
      if (!faction.support) continue;
      const design = weaponDesign({ weapon: "machineGun", weaponId: faction.support });
      expect(viewReloadPlan(design, "machineGun"), faction.support).toBeDefined();
    }
  });

  it("starts and ends every plan with the gun and hands at rest, its keys in order", () => {
    for (const w of carried) {
      const plan = viewReloadPlan(weaponDesign(w));
      if (!plan) continue;
      for (const track of [plan.hold, plan.magazine, plan.loader?.keys, plan.right, plan.left])
        for (let i = 1; i < (track?.length ?? 0); i++) expect(track![i].t, w.weaponId).toBeGreaterThanOrEqual(track![i - 1].t);
      if (plan.magazine) for (const t of [0, 1]) expect(poseAt(plan.magazine, t), w.weaponId).toEqual({ at: [0, 0, 0], turn: [0, 0, 0] });
      expect(coverAt(plan.cover, 0) + coverAt(plan.cover, 1)).toBe(0);
      if (weaponDesign(w)!.reload === "shells") continue; // Held up between shells.
      for (const t of [0, 1]) expect(poseAt(plan.hold, t).at, w.weaponId).toEqual([0, 0, 0]);
    }
  });

  // Cody, 2026-12-22: reloads "cannot be invisible".
  const seen = [...carried.filter((w) => !weaponDesign(w)?.clip), ...trainers];
  it.each(seen)("keeps the $weaponId, what goes into it and a hand in the picture", ({ weapon, weaponId }) => {
    const { r, p, destroy } = modelScene("british", 0, { weapon, weaponId });
    try {
      r.createFirstPersonRig();
      const ticks = weaponProfile(p).reloadTicks;
      Object.assign(p, { command: { ...idle(), firstPerson: true }, ammo: 0, reloadAt: 100 + ticks });
      const rig = r.firstPersonRig,
        view = new pc.Mat4(),
        up = Math.tan((25 * Math.PI) / 180);
      const inView = (at: pc.Vec3) => {
        const v = view.transformPoint(at);
        return v.z < -0.1 && Math.abs(v.x / v.z) < up * (16 / 9) && Math.abs(v.y / v.z) < up;
      };
      const part = () => (rig.reload.loader?.getLocalScale().x ? rig.reload.loader : rig.magazine) as pc.Entity;
      const local = (e: pc.Entity) => rig.rifle.getWorldTransform().clone().invert().transformPoint(e.getPosition());
      const rest = local(rig.magazine).clone();
      let gun = 0,
        moved = 0,
        hand = 0;
      const steps = 24;
      for (let i = 0; i < 12; i++) r.drawFirstPerson(p, 100, 1 / 60);
      for (let i = 1; i < steps; i++) {
        const tick = 100 + (i / steps) * ticks;
        r.animateSoldier(p, 0, 0, 1 / 60, tick);
        for (let k = 0; k < 6; k++) r.drawFirstPerson(p, tick, 1 / 60);
        view.copy(r.camera.getWorldTransform()).invert();
        if (inView(rig.rifle.getWorldTransform().transformPoint(new pc.Vec3(0, 0.03, -0.1)))) gun++;
        expect(rig.magazine.getLocalScale().length(), `magazine at ${i / steps}`).toBeGreaterThan(0);
        const piece = part();
        if (inView(piece.getPosition()) && (piece !== rig.magazine || local(piece).distance(rest) > 0.03)) moved++;
        if (rig.hands.some((h: { frame: pc.Entity }) => inView(h.frame.getPosition()))) hand++;
      }
      expect(gun).toBeGreaterThanOrEqual(steps - 2);
      expect(moved, "frames with the magazine or rounds on the move").toBeGreaterThanOrEqual(3);
      expect(hand, "frames with a hand").toBeGreaterThanOrEqual(steps / 2);
    } finally {
      destroy();
    }
  });
});

describe("mounted guns", () => {
  it("takes the feed off and puts it back, and leaves the gun as it was", () => {
    for (const style of ["belt", "strip", "pan"] as const) {
      const plan = mountedReloads[style],
        far = Math.max(...plan.magazine.map((k) => Math.hypot(...(k.at ?? [0, 0, 0]))));
      expect(far).toBeGreaterThan(0.4);
      expect(crankAt(plan, plan.crank[0][0])).toBe(0);
      expect(crankAt(plan, (plan.crank[0][0] + plan.crank[0][1]) / 2)).toBeCloseTo(1, 5);
      const { r, destroy } = modelScene(),
        feed: pc.Entity = r.joint("feed", r.app.root),
        gun: MountedParts = {
          style,
          frame: feed,
          feed,
          feedAt: new pc.Vec3(0.1, 0.02, 0),
          grips: [
            [-0.1, 0, 0.3],
            [0.1, 0, 0.3],
          ],
          upright: true,
        };
      poseMounted(gun, 0.3);
      expect(feed.getLocalPosition().distance(gun.feedAt)).toBeGreaterThan(0.1);
      poseMounted(gun, undefined);
      expect(feed.getLocalPosition().distance(gun.feedAt)).toBeLessThan(1e-6);
      destroy();
    }
  });
  it("opens a field gun's breech for the case to come out and the round to go in", () => {
    expect(fieldGunLoading(0).open + fieldGunLoading(1).open).toBe(0);
    for (const t of [0.2, 0.5, 0.7]) expect(fieldGunLoading(t).open).toBe(1);
    expect(fieldGunLoading(0.2)).toMatchObject({ shown: true, spent: true });
    expect(fieldGunLoading(0.6)).toMatchObject({ shown: true, spent: false, lean: 1 });
    expect(fieldGunLoading(0.95).shown).toBe(false);
  });
});
