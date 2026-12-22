import { describe, expect, it } from "vitest";
import * as pc from "playcanvas";
import { clipBolt, clipCues, clipPlan, clipState, type ClipLoading } from "./rifle-reload";
import { weaponDesign } from "./weapon-design";
import { modelScene } from "../tools/model-scene";
import { idle } from "./command";
import { weaponProfile, armLengths } from "./weapons";
const loadings: [ClipLoading, number][] = [
  ["charger", 10],
  ["charger", 4],
  ["stripper", 5],
  ["enbloc", 5],
  ["single", 1],
];
describe("rifle clip plans", () => {
  it("gives each rifle family its own loading", () => {
    const of = (weaponId: string) => weaponDesign({ weapon: "serviceRifle", weaponId })?.clip;
    expect(["SMLE Mk III", "Scoped SMLE", "Periscope rifle"].map(of)).toEqual(["charger", "charger", "charger"]);
    expect(["Gewehr 98", "Karabiner 98AZ", "Mauser 1903"].map(of)).toEqual(["stripper", "stripper", "stripper"]);
    expect(["Berthier Mle 1916", "Berthier Mle 1892 M16"].map(of)).toEqual(["enbloc", "enbloc"]);
    expect(of("Tankgewehr M1918")).toBe("single");
    expect(of("Scoped Lebel")).toBeUndefined();
  });
  it.each(loadings)("%s (%i spent) keeps keys in order, presses before the bolt closes and returns to the trigger", (loading, need) => {
    const plan = clipPlan(loading, need);
    expect(plan.keys[0]).toMatchObject({ t: 0, at: "trigger" });
    expect(plan.keys.at(-1)).toMatchObject({ t: 1, at: "trigger" });
    for (let i = 1; i < plan.keys.length; i++) expect(plan.keys[i].t).toBeGreaterThan(plan.keys[i - 1].t);
    for (const trip of plan.trips) {
      expect(trip.press[1]).toBeLessThanOrEqual(plan.boltClose[0]);
      expect(trip.seat).toBeGreaterThanOrEqual(plan.boltOpen[1]);
    }
    // The bolt is fully back while rounds go in, and home at the end.
    for (const trip of plan.trips) expect(clipBolt(plan, (trip.press[0] + trip.press[1]) / 2).pull).toBeCloseTo(1, 5);
    expect(clipBolt(plan, 0.97)).toMatchObject({ lift: 0, pull: 0 });
  });
  it("loads the SMLE from two chargers only when more than five rounds are spent", () => {
    expect(clipPlan("charger", 10).trips).toHaveLength(2);
    expect(clipPlan("charger", 5).trips).toHaveLength(1);
    const two = clipPlan("charger", 10);
    // The first empty charger is pulled out by hand, the second flicked out by the bolt.
    expect(clipState(two, 0.45)).toMatchObject({ carrying: true, rounds: 0, seated: null });
    expect(clipState(two, 0.55)).toMatchObject({ carrying: true, rounds: 5 });
    expect(clipState(two, 0.66).seated!.strip).toBeGreaterThan(0.3);
    expect(clipState(two, 0.85).flick).toBeGreaterThan(0);
    expect(clipState(two, 0.95)).toMatchObject({ seated: null, flick: null, carrying: false });
  });
  it("lets a Berthier packet go inside with the hand and never stand in the guides", () => {
    const plan = clipPlan("enbloc");
    for (let t = 0; t < 1; t += 0.01) expect(clipState(plan, t).seated).toBeNull();
    expect(clipState(plan, 0.55)).toMatchObject({ carrying: true, rounds: 5, pressing: true });
    expect(clipState(plan, 0.62).carrying).toBe(false);
    expect(plan.flick).toBeUndefined();
  });
  it("voices each step once, however the ticks are grouped", () => {
    const plan = clipPlan("charger", 10),
      duration = 66;
    const byTick = Array.from({ length: duration }, (_, i) => clipCues(plan, duration, i - 1, i)).flat();
    const bySnapshots = [0, 7, 21, 40, 52, 65].flatMap((to, i, a) => clipCues(plan, duration, i ? a[i - 1] : -1, to));
    expect(byTick).toEqual(["seat", "strip", "seat", "strip", "clipEject"]);
    expect(bySnapshots).toEqual(byTick);
  });
});

describe("first-person clips", () => {
  const wrist = (rig: { arms: { elbow: pc.Entity }[] }) =>
    rig.arms[1].elbow.getWorldTransform().transformPoint(new pc.Vec3(0, -armLengths.forearm, 0));
  const frame = (r: any, p: any, t: number) => {
    const tick = 100 + Math.round(t * weaponProfile(p).reloadTicks);
    r.animateSoldier(p, 0, 0, 1 / 60, tick);
    r.drawFirstPerson(p, tick, 1 / 60);
    return r.firstPersonRig;
  };
  const shown = (e: pc.Entity) => e.getLocalScale().length() > 0;
  it("stands the SMLE charger in the guides, strips its rounds down and the bolt throws it out", () => {
    const { r, p, destroy } = modelScene("british");
    try {
      r.createFirstPersonRig();
      Object.assign(p, { command: { ...idle(), firstPerson: true }, ammo: 0, reloadAt: 100 + weaponProfile(p).reloadTicks });
      const seated = () => r.firstPersonRig.seatedClip;
      let rig = frame(r, p, 0.25);
      expect(shown(rig.reloadMagazine)).toBe(true);
      expect(rig.carriedClip.brass.filter(shown)).toHaveLength(5);
      expect(rig.reloadMagazine.getPosition().distance(rig.hands[1].frame.getPosition())).toBeLessThan(0.035);
      expect(shown(seated().root)).toBe(false);
      rig = frame(r, p, 0.31);
      expect(shown(rig.reloadMagazine)).toBe(false);
      expect(shown(seated().root)).toBe(true);
      const top = seated().brass.map((b: pc.Entity) => b.getPosition().clone());
      rig = frame(r, p, 0.37);
      // Rounds go down the rifle (into the magazine), not along it.
      const down = rig.rifle.up.clone().mulScalar(-1);
      seated().brass.forEach((b: pc.Entity, i: number) => expect(b.getPosition().clone().sub(top[i]).dot(down)).toBeGreaterThan(0.02));
      // The empty charger comes out in the hand with no rounds on it.
      rig = frame(r, p, 0.46);
      expect(shown(seated().root)).toBe(false);
      expect(shown(rig.reloadMagazine)).toBe(true);
      expect(shown(rig.carriedClip.bridge)).toBe(true);
      expect(rig.carriedClip.brass.filter(shown)).toHaveLength(0);
      rig = frame(r, p, 0.72);
      expect(shown(seated().root)).toBe(true);
      expect(seated().brass.filter(shown)).toHaveLength(0);
      const rest = seated().root.getLocalPosition().clone();
      rig = frame(r, p, 0.85);
      const flung = seated().root.getLocalPosition().clone().sub(rest);
      expect(flung.x).toBeGreaterThan(0.05);
      expect(flung.y).toBeGreaterThan(0.03);
      rig = frame(r, p, 0.95);
      expect(shown(seated().root)).toBe(false);
    } finally {
      destroy();
    }
  });
  it("carries the Berthier packet into the well with the clip wrapped round the rounds", () => {
    const { r, p, destroy } = modelScene("french");
    try {
      r.createFirstPersonRig();
      expect(r.firstPersonRig.seatedClip).toBeUndefined();
      Object.assign(p, { command: { ...idle(), firstPerson: true }, ammo: 0, reloadAt: 100 + weaponProfile(p).reloadTicks });
      let rig = frame(r, p, 0.5);
      expect(shown(rig.reloadMagazine)).toBe(true);
      expect(rig.carriedClip.bridge.getLocalScale().y).toBeGreaterThan(rig.carriedClip.bridgeScale.y * 2);
      const high = rig.reloadMagazine.getPosition().clone();
      rig = frame(r, p, 0.58);
      expect(rig.reloadMagazine.getPosition().clone().sub(high).dot(rig.rifle.up)).toBeLessThan(-0.03);
      rig = frame(r, p, 0.64);
      expect(shown(rig.reloadMagazine)).toBe(false);
    } finally {
      destroy();
    }
  });
});
