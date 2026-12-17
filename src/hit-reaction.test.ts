import { test, expect } from "vitest";
import { flinchTicks, hitFlinch, markPlacement, recordHit, woundedPosture, woundRules, type HitRecord } from "./hit-reaction";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import { industrialMap, groundHeight } from "./map";
import { artilleryExplosionProfile } from "./destruction";
import { modelScene } from "../tools/model-scene";
import { soldierSnapshot, decodeSoldier } from "./coop/soldier-snapshot";

// Facing north (yaw 0): forward is -z, right is +x.
const body = (over = {}) => ({ id: 3, x: 0, z: 0, yaw: 0, hp: 100, ...over }) as any;

test("a hit is recorded by struck side and direction, and leaves at most three wound marks", () => {
  const p = body();
  recordHit(p, 10, "chest", { x: 0, z: -20 }, { x: 0.12, y: 1.3, z: -0.1 });
  expect(p.lastHit).toMatchObject({ tick: 10, zone: "chest", side: 1, front: true, strength: 1 });
  recordHit(p, 20, "legs", { x: -5, z: 20 }, { x: -0.1, y: 0.4, z: 0.05 });
  expect(p.lastHit).toMatchObject({ zone: "legs", side: -1, front: false });
  recordHit(p, 30, "head", { x: 0, z: -20 }, { x: 0.05, y: 1.7, z: -0.1 });
  expect(p.woundMarks).toHaveLength(2);
  recordHit(p, 40, "arms", { x: 0, z: -20 }, { x: 0.3, y: 1.3, z: 0 });
  recordHit(p, 50, "stomach", { x: 0, z: -20 }, { x: -0.1, y: 1, z: -0.1 });
  expect(p.woundMarks.map((m: any) => m.zone)).toEqual(["legs", "arms", "stomach"]);
  // The same wound again doesn't take a second patch.
  recordHit(p, 60, "stomach", { x: 0, z: -20 }, { x: -0.1, y: 1, z: -0.1 });
  expect(p.woundMarks).toHaveLength(3);
  expect(p.woundMarks.at(-1).zone).toBe("stomach");
  recordHit(p, 70, "blast", { x: 6, z: 0 }, { x: 0, y: 1, z: 0 }, 0.5);
  expect(p.lastHit).toMatchObject({ zone: "blast", side: 1, strength: 0.5 });
});

test("flinches turn away from the round, stumble from the body, buckle at the legs, and end on time", () => {
  const hit = (zone: HitRecord["zone"], side = 1, front = true): HitRecord => ({ tick: 100, zone, side, front, strength: 1 });
  const peak = (h: HitRecord) => hitFlinch(h, 102);
  expect(peak(hit("arms", 1)).twist).toBeLessThan(-15);
  expect(peak(hit("arms", -1)).twist).toBeGreaterThan(15);
  expect(peak(hit("chest", 1, true)).pitch).toBeGreaterThan(5);
  expect(peak(hit("chest", 1, false)).pitch).toBeLessThan(-5);
  expect(peak(hit("stomach")).upper).toBeLessThan(-10);
  expect(peak(hit("legs")).drop).toBeGreaterThan(peak(hit("arms")).drop + 0.08);
  expect(peak(hit("blast")).drop).toBeGreaterThan(0.15);
  for (const zone of ["arms", "head", "chest", "stomach", "legs", "blast"] as const) {
    expect(hitFlinch(hit(zone), 99)).toEqual(hitFlinch(null, 0));
    expect(hitFlinch(hit(zone), 100 + flinchTicks[zone])).toEqual(hitFlinch(null, 0));
    expect(Math.abs(hitFlinch(hit(zone), 100 + flinchTicks[zone] - 1).twist)).toBeLessThan(Math.abs(peak(hit(zone)).twist) * 0.1 + 1e-9);
  }
  // The chest and stomach hold the stumble longer than an arm.
  expect(flinchTicks.chest).toBeGreaterThan(flinchTicks.arms);
});

test("wounded posture starts below 35 HP, favours the body wound and limps on a wounded leg", () => {
  expect(woundedPosture({ hp: woundRules.hp, woundMarks: [] }).weight).toBe(0);
  expect(woundedPosture({ hp: 0, woundMarks: [] }).weight).toBe(0);
  const marks = [
    { zone: "legs", side: -1, front: true },
    { zone: "chest", side: 1, front: true },
    { zone: "arms", side: -1, front: true },
  ] as const;
  const w = woundedPosture({ hp: 20, woundMarks: [...marks] });
  expect(w.weight).toBeGreaterThan(0.45);
  expect(w.weight).toBeLessThanOrEqual(1);
  expect(w.zone).toBe("chest");
  expect(w.side).toBe(1);
  expect(w.limp).toBe(-1);
  expect(woundedPosture({ hp: 6, woundMarks: [] }).weight).toBeGreaterThan(woundedPosture({ hp: 30, woundMarks: [] }).weight);
  expect(markPlacement({ zone: "chest", side: 1, front: true })).toMatchObject({ joint: "upper", z: -0.2 });
  expect(markPlacement({ zone: "chest", side: 1, front: false }).z).toBeLessThan(0);
  expect(markPlacement({ zone: "legs", side: 1, front: false }).z).toBeGreaterThan(0);
  expect(markPlacement({ zone: "legs", side: -1, front: true }).joint).toBe("leg");
});

function scene() {
  const map = { ...industrialMap, boxes: [] };
  const g = new Game(new WorldCollision(map), true, 3000, 12345, undefined, { map, teamSize: 1, assaults: false, ambientArtillery: false });
  g.artillery.enabled = false;
  g.tick = 100;
  const p = g.players[1];
  Object.assign(p, { x: 0, z: 0, y: 0, yaw: 0, protectedUntil: 0, nextThink: 1e9 });
  Object.assign(g.players[0], { x: 0, z: -20, y: 0, protectedUntil: 0 });
  return { g, p };
}

test("the simulation records a survived bullet hit and its wound, clears them on respawn, and plays the same either way", () => {
  const { g, p } = scene();
  const shot = {
    id: 1,
    actor: 0,
    team: g.players[0].team,
    weapon: "serviceRifle",
    weaponId: "Lebel",
    origin: { x: 0, y: 1.5, z: -20 },
    x: 0,
    y: 1.2,
    z: -0.2,
    vx: 0,
    vy: 0,
    vz: 288,
    remaining: 50,
    bornAt: 99,
  } as any;
  (g as any).impact(shot, { x: 0.25, y: 0.6, z: -0.1 }, p, shot.origin);
  expect(p.hp).toBeGreaterThan(0);
  expect(p.hp).toBeLessThan(100);
  expect(p.lastHit).toMatchObject({ tick: 100, zone: "legs", side: 1, front: true });
  expect(p.woundMarks).toEqual([{ zone: "legs", side: 1, front: true }]);
  // Co-op clients draw the same wound.
  const remote = decodeSoldier(soldierSnapshot(p, g.tick));
  expect(remote.lastHit).toEqual(p.lastHit);
  expect(remote.woundMarks).toEqual(p.woundMarks);
  expect(decodeSoldier(soldierSnapshot(p, g.tick + 30)).lastHit).toBeNull();
  g.respawn(p);
  expect(p.lastHit).toBeNull();
  expect(p.woundMarks).toEqual([]);
  // Nothing the simulation does reads the record.
  const a = scene(),
    b = scene();
  a.p.lastHit = { tick: 100, zone: "chest", side: 1, front: true, strength: 1 };
  a.p.woundMarks = [{ zone: "chest", side: 1, front: true }];
  for (let i = 0; i < 90; i++) {
    a.g.step(idle());
    b.g.step(idle());
  }
  const strip = (q: any) => {
    const { lastHit, woundMarks, ...rest } = q;
    return rest;
  };
  expect(strip(a.p)).toEqual(strip(b.p));
});

test("a blast that leaves a soldier standing knocks them back; one that kills records nothing", () => {
  const near = scene(),
    far = scene();
  const profile = { ...artilleryExplosionProfile, radius: 8, damage: 60 };
  far.g.explode({ x: 6, y: 0.3, z: 0 }, 0, far.g.players[0].team, profile);
  expect(far.p.hp).toBeGreaterThan(0);
  expect(far.p.hp).toBeLessThan(100);
  expect(far.p.lastHit).toMatchObject({ zone: "blast", side: 1 });
  expect(far.p.lastHit!.strength).toBeLessThan(0.5);
  near.g.explode({ x: 0.3, y: 0.3, z: 0 }, 0, near.g.players[0].team, { ...profile, damage: 500 });
  expect(near.p.hp).toBe(0);
  expect(near.p.lastHit).toBeFalsy();
});

test("rendered soldier flinches, shows wound patches and presses a hand to the wound, simulation untouched", () => {
  const { r, p, destroy } = modelScene("british");
  try {
    r.map = industrialMap;
    const rig = r.soldiers[0];
    p.y = groundHeight(0, 0, industrialMap);
    r.people[0].setPosition(0, p.y, 0);
    p.command = idle();
    for (let i = 0; i < 20; i++) r.animateSoldier(p, 0, 0, 1 / 60, 100 + i / 2);
    const calm = rig.upper.getRotation().clone(),
      hand = rig.arms[0].elbow.getPosition().clone();
    expect(rig.woundPatches.every((w: any) => w.part.getLocalScale().x === 0)).toBe(true);
    recordHit(p, 110, "chest", { x: 0, z: -20 }, { x: 0.12, y: 1.3, z: -0.1 });
    const before = structuredClone(p);
    r.animateSoldier(p, 0, 0, 1 / 60, 111);
    const turned = rig.upper.getRotation();
    expect(Math.abs(turned.dot(calm))).toBeLessThan(0.995);
    expect(rig.woundPatches[0].part.getLocalScale().x).toBeGreaterThan(0);
    expect(rig.woundPatches[0].part.parent).toBe(rig.upper);
    expect(rig.woundPatches[1].part.getLocalScale().x).toBe(0);
    // A leg wound's patch rides on that thigh.
    recordHit(p, 112, "legs", { x: 0, z: -20 }, { x: -0.12, y: 0.5, z: -0.1 });
    r.animateSoldier(p, 0, 0, 1 / 60, 113);
    expect(rig.woundPatches[1].part.parent).toBe(rig.legs[0].hip);
    // Over time the flinch settles; badly hurt, the left hand leaves the rifle for the chest wound.
    p.hp = 15;
    for (let i = 0; i < 90; i++) r.animateSoldier(p, 0, 0, 1 / 60, 130 + i / 2);
    expect(rig.woundHand).toBeGreaterThan(0.9);
    expect(rig.arms[0].elbow.getPosition().distance(hand)).toBeGreaterThan(0.05);
    // Raising the rifle puts the hand back on it.
    p.command = { ...idle(), aim: true };
    for (let i = 0; i < 90; i++) r.animateSoldier(p, 0, 0, 1 / 60, 200 + i / 2);
    expect(rig.woundHand).toBeLessThan(0.1);
    p.command = idle();
    p.hp = before.hp;
    const { lastHit, woundMarks, ...rest } = p as any,
      { lastHit: l0, woundMarks: w0, ...rest0 } = before as any;
    expect(rest).toEqual(rest0);
  } finally {
    destroy();
  }
});
