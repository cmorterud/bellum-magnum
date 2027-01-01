import * as pc from "playcanvas";
import { expect, it } from "vitest";
import { modelScene } from "../tools/model-scene";
import { type MountedParts, poseMounted } from "./render/mounted-gun";
import { poseCrew } from "./render/crew-pose";
import { mortarRules } from "./mortar-stats";
import type { Emplacement } from "./emplacements";

const wrist = new pc.Vec3(0, -0.36, 0);

it.each(["Vickers", "MG 08", "Hotchkiss M1914"])("the gunner's hands are on his %s, and on the feed as he changes it", (weaponId) => {
  const { r, p, g, destroy } = modelScene("british");
  try {
    r.weaponTemplates ??= new Map();
    r.emplacementMeshes ??= new Map();
    const mesh = r.buildEmplacement(weaponId),
      rig = r.soldiers[0],
      gun = mesh.mounted!,
      hands = () => rig.arms.map((a: { elbow: pc.Entity }): pc.Vec3 => a.elbow.getWorldTransform().transformPoint(wrist, new pc.Vec3()));
    mesh.root.setPosition(0, 0, -0.8);
    r.emplacementMeshes.set(7, mesh);
    const stand = { owner: 7, weaponId, lastShotAt: -1000 } as Emplacement;
    Object.assign(p, { mountedGun: 7, crouched: true });
    const scene = { ...g, emplacements: new Map([[7, stand]]) } as unknown as Parameters<typeof poseCrew>[1];
    const pose = (tick: number) => {
      r.animateSoldier(p, 0, 0, 1 / 30, tick);
      poseCrew(r, scene, p, rig, tick);
    };
    for (let i = 0; i < 40; i++) pose(i);
    const onGrips = hands();
    (gun as MountedParts).grips.forEach((grip, i) => {
      expect(onGrips[i].distance(gun.frame.getWorldTransform().transformPoint(new pc.Vec3(...grip)))).toBeLessThan(0.05);
    });
    // The feed comes off in a hand.
    poseMounted(gun, 0.28);
    pose(41);
    const feed = gun.feed.getPosition();
    expect(Math.min(...hands().map((h: pc.Vec3) => h.distance(feed)))).toBeLessThan(0.35);
  } finally {
    destroy();
  }
});

it("the man at a trench mortar picks up a bomb, holds it over the mouth and lays it back", () => {
  const { r, p, g, destroy } = modelScene("british");
  try {
    r.weaponTemplates ??= new Map();
    r.emplacementMeshes ??= new Map();
    const mesh = r.buildEmplacement("Stokes 3-inch mortar"),
      rig = r.soldiers[0],
      spare: pc.Entity = mesh.bomb!.spare!,
      lies = spare.getPosition().clone();
    mesh.root.setPosition(0, 0, -mortarRules.operatorOffset);
    lies.z -= mortarRules.operatorOffset;
    mesh.barrel.setLocalEulerAngles(-25, 0, 0);
    r.emplacementMeshes.set(7, mesh);
    Object.assign(p, { mountedGun: 7, crouched: true });
    const stand = { owner: 7, weaponId: mesh.name, mortar: {}, lastShotAt: 100 } as unknown as Emplacement;
    const scene = { ...g, emplacements: new Map([[7, stand]]) } as unknown as Parameters<typeof poseCrew>[1];
    const until = (tick: number) => {
      for (let i = tick - 30; i <= tick; i++) {
        // Drawing the mortar lays the bomb down each frame, before its man is posed.
        spare.setPosition(lies);
        r.animateSoldier(p, 0, 0, 1 / 30, i);
        poseCrew(r, scene, p, rig, i);
      }
      return rig.arms[1].elbow.getWorldTransform().transformPoint(wrist, new pc.Vec3()) as pc.Vec3;
    };
    until(130);
    expect(spare.getPosition().distance(lies)).toBeLessThan(0.01);
    const held = until(190),
      mouth = mesh.slide.getWorldTransform().transformPoint(new pc.Vec3(0, mesh.bomb!.mouth, 0), new pc.Vec3());
    expect(spare.getPosition().distance(held)).toBeLessThan(0.15);
    expect(spare.getPosition().distance(mouth)).toBeLessThan(0.25);
    until(240);
    expect(spare.getPosition().distance(lies)).toBeLessThan(0.15);
  } finally {
    destroy();
  }
});
