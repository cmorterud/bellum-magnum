import { expect, it } from "vitest";
import { hipSpread } from "./hip-fire";
import { lmgBrace, lmgRules, lmgStride } from "./lmg-handling";
import { testYard, type MapDefinition } from "./map";
import { raiseSights } from "./test-sights";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import { duel } from "../tools/lmg-duel";
import { weaponStats } from "./weapon-stats";

const sandbags = (h: number): MapDefinition => ({ ...testYard, boxes: [{ x: 0, z: -0.6, w: 2, d: 0.4, h, kind: "sandbag" }] });
const gunner = (extra: object = {}) => ({ x: 0, y: 0, z: 0, yaw: 0, ...extra });

it("braces a light machine gun lying down, or on cover at chest height standing and waist height crouched", () => {
  expect(lmgBrace(gunner({ prone: true }), testYard)).toBe("prone");
  expect(lmgBrace(gunner(), { ...testYard, boxes: [] })).toBeUndefined();
  expect(lmgBrace(gunner(), sandbags(1.25))).toBe("rested");
  // Too low to rest on standing, right for a crouched gunner.
  expect(lmgBrace(gunner(), sandbags(0.7))).toBeUndefined();
  expect(lmgBrace(gunner({ crouched: true }), sandbags(0.7))).toBe("rested");
  // A wall over the gunner's head is no rest; nor is cover behind him.
  expect(lmgBrace(gunner(), sandbags(2.4))).toBeUndefined();
  expect(lmgBrace(gunner({ yaw: Math.PI }), sandbags(1.25))).toBeUndefined();
  // No rest while climbing.
  expect(lmgBrace(gunner({ mantle: {} }), sandbags(1.25))).toBeUndefined();
});

it("keeps an aimed light machine gun wandering until it is braced, while an aimed rifle stays true", () => {
  const g = new Game(new WorldCollision(testYard), true, 1000, 3, undefined, { map: testYard });
  const [rifleman, gunnerSoldier] = [g.players[1], g.players[2]];
  gunnerSoldier.weapon = "machineGun";
  gunnerSoldier.weaponId = "MG 08/15";
  for (const p of [rifleman, gunnerSoldier]) {
    raiseSights(p);
    p.vx = p.vz = 0;
    p.crouched = false;
    p.prone = false;
  }
  expect(hipSpread(rifleman, g.tick)).toBe(0);
  expect(hipSpread(gunnerSoldier, g.tick)).toBeCloseTo(lmgRules.unbracedAimed);
  gunnerSoldier.crouched = true;
  expect(hipSpread(gunnerSoldier, g.tick)).toBeCloseTo(lmgRules.crouchedAimed);
  expect(hipSpread(gunnerSoldier, g.tick, "rested")).toBeCloseTo(lmgRules.bracedAimed);
  gunnerSoldier.crouched = false;
  gunnerSoldier.prone = true;
  expect(hipSpread(gunnerSoldier, g.tick)).toBeCloseTo(lmgRules.bracedAimed);
  gunnerSoldier.prone = false;
  gunnerSoldier.vx = 2.8;
  expect(hipSpread(gunnerSoldier, g.tick)).toBeCloseTo(lmgRules.moving);
});

it("slows a gunner carrying the gun, most of all with the sights up", () => {
  expect(lmgStride(7, true, false)).toBe(lmgRules.sprint);
  expect(lmgStride(4.5, false, false)).toBe(lmgRules.walk);
  expect(lmgStride(4.5, false, true)).toBe(lmgRules.aimedWalk);
  expect(lmgStride(2.25, false, false)).toBe(2.25);
});

it("lets a rifleman out-shoot a held light machine gun at range, and a braced one out-shoot the rifleman", () => {
  // A bot's rifle, which needs two hits to the chest: a player's kills with the first (Cody, 2026-12-29).
  const smle = weaponStats.find((w) => w.name === "SMLE Mk III")!,
    botSmle = { ...smle, damage: { ...smle.damage, chest: smle.botDamage!.chest! } };
  const rifle = duel(botSmle, { label: "standing" }, 60, 200).seconds;
  for (const name of ["Lewis Mk I", "MG 08/15", "Chauchat"]) {
    const w = weaponStats.find((s) => s.name === name)!;
    expect(duel(w, { label: "standing" }, 60, 200).seconds).toBeGreaterThan(rifle * 1.5);
    expect(duel(w, { label: "walking", speed: 4.5 }, 60, 200).within).toBeLessThan(0.2);
    expect(duel(w, { label: "prone", prone: true }, 60, 200).seconds).toBeLessThan(rifle);
    expect(duel(w, { label: "on a parapet", rested: true }, 60, 200).seconds).toBeLessThan(rifle);
  }
});
