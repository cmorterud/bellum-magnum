import { expect, it } from "vitest";
import { actionRock, boltDip, boltStroke, kickSprings, viewKick } from "./view-kick";
import { weaponProfile } from "./weapons";

const shooter = (weapon: "serviceRifle" | "pistol" | "shotgun" | "machineGun" | "smg", shots = 1) => ({
  weapon,
  hp: 100,
  lastShotAt: 100,
  reloadAt: 0,
  recoilShots: shots,
  id: 0,
});

it("shoves the weapon back, swings past its rest and comes home without a step", () => {
  for (const weapon of Object.keys(kickSprings).filter((k) => k !== "rifle") as Parameters<typeof shooter>[0][]) {
    const p = shooter(weapon),
      frames = Array.from({ length: 280 }, (_, i) => viewKick(p, 100 + i / 10));
    expect(frames[0], weapon).toMatchObject({ back: 0, rise: 0 });
    const top = Math.max(...frames.map((f) => f.rise));
    expect(top, weapon).toBeGreaterThan(0.6);
    // It dips under the rest on the way back, but never by as much as it rose.
    const dip = Math.min(...frames.map((f) => f.rise));
    expect(dip, weapon).toBeLessThan(-0.01);
    expect(dip, weapon).toBeGreaterThan(-top * 0.45);
    for (let i = 1; i < frames.length; i++) expect(Math.abs(frames[i].rise - frames[i - 1].rise), weapon).toBeLessThan(0.45);
    const last = frames[269];
    expect(Math.abs(last.rise) + Math.abs(last.back) + Math.abs(last.side) + Math.abs(last.roll), weapon).toBeLessThan(0.002);
  }
});

it("is off the man again by the time a rifle's round reaches him at 25 m, down the sights", () => {
  const p = shooter("serviceRifle"),
    aimed = Array.from({ length: 280 }, (_, i) => viewKick(p, 100 + i / 10, 1).rise),
    top = Math.max(...aimed);
  expect(top).toBeGreaterThan(0.6);
  for (const rise of aimed.slice(26, 60)) expect(rise).toBeLessThan(0.05);
  expect(Math.min(...aimed)).toBeGreaterThan(-top * 0.45);
  expect(viewKick(p, 102.8).rise).toBeGreaterThan(0.2);
});

it("gives every round a kick of its own, the same each time it is drawn", () => {
  const at = (shots: number) => viewKick(shooter("serviceRifle", shots), 101.5);
  expect(new Set([1, 2, 3, 4].map((n) => at(n).side.toFixed(4))).size).toBe(4);
  expect(at(3)).toEqual(at(3));
});

it("rocks the weapon only while the bolt or slide is worked, starting and ending at rest", () => {
  for (const weapon of ["serviceRifle", "shotgun"] as const) {
    const p = shooter(weapon),
      cycle = weaponProfile(p).shotTicks;
    let most = 0,
      before = { pitch: 0, roll: 0 };
    for (let t = 0; t <= cycle; t += 0.25) {
      const rock = actionRock(p, 100 + t) ?? { pitch: 0, roll: 0 };
      most = Math.max(most, Math.abs(rock.pitch));
      expect(Math.abs(rock.roll - before.roll), `${weapon} ${t}`).toBeLessThan(2.5);
      expect(Math.abs(rock.pitch - before.pitch), `${weapon} ${t}`).toBeLessThan(2.5);
      before = rock;
    }
    expect(most, weapon).toBeGreaterThan(3);
    expect(actionRock(p, 100 + cycle)).toBeUndefined();
  }
  expect(actionRock(shooter("machineGun"), 102)).toBeUndefined();
});

it("runs an automatic's bolt once a round, home before the next", () => {
  for (const weapon of ["machineGun", "smg"] as const) {
    const p = shooter(weapon);
    expect(Math.max(...Array.from({ length: 30 }, (_, i) => boltStroke(p, 100 + i / 10)))).toBeGreaterThan(0.95);
    expect(boltStroke(p, 100 + weaponProfile(p).shotTicks)).toBe(0);
  }
  expect(boltStroke(shooter("serviceRifle"), 101)).toBe(0);
});

it("sinks a rifle while its bolt is worked in the sights, and has it back before the next shot", () => {
  const p = shooter("serviceRifle"),
    cycle = weaponProfile(p).shotTicks,
    dips = Array.from({ length: cycle * 4 + 1 }, (_, i) => boltDip(p, 100 + i / 4, 1));
  const deepest = Math.max(...dips);
  expect(deepest).toBeGreaterThan(0.045);
  // The shot itself and the next one are fired from where the sights were.
  expect([dips[0], dips[cycle * 4]]).toEqual([0, 0]);
  // No jump: it takes at least a tick and a quarter each way.
  for (let i = 1; i < dips.length; i++) expect(Math.abs(dips[i] - dips[i - 1])).toBeLessThan(deepest / 5);
  expect(boltDip(p, 100 + cycle / 2, 0)).toBe(0);
  expect(boltDip(shooter("shotgun"), 100 + cycle / 2, 1)).toBe(0);
  // The Gewehr's straight bolt swings up where the SMLE's bent one stays low.
  const middle = (weaponId: string) => boltDip({ ...p, weaponId }, 100 + weaponProfile({ ...p, weaponId }).shotTicks / 2, 1);
  expect(middle("Gewehr 98")).toBeGreaterThan(middle("SMLE Mk III") + 0.03);
});
