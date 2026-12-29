import { expect, it } from "vitest";
import { WorldCollision } from "./collision-world";
import { battleHTML } from "./app/pause-page";
import { testYard } from "./map";
import { killingChestHit, parseRifleRule, tryRifles, type RifleRule } from "./rifle-trial";
import { Game } from "./simulation";
import type { Projectile } from "./sim-types";

// What a round from this weapon does to a man at the origin, from `distance` metres off.
function hit(rule: RifleRule | undefined, weaponId = "SMLE Mk III", distance = 20, actor = 0, y = 1.3) {
  const map = { ...testYard, boxes: [] };
  const g = new Game(new WorldCollision(map), true, 3000, 42, undefined, {
    map,
    ambientArtillery: false,
    teamSize: 2,
    humanPlayerIds: [0],
  });
  tryRifles(g, rule);
  const victim = g.players.find((p) => p.team !== g.players[actor].team)!;
  Object.assign(victim, { x: 0, y: 0, z: 0, yaw: 0, crouched: false, prone: false });
  const shot = {
    actor,
    team: g.players[actor].team,
    weapon: "serviceRifle",
    weaponId,
    origin: { x: 0, y, z: distance },
  } as unknown as Projectile;
  return g.projectileDamage(shot, { x: 0, y, z: 0 }, victim);
}

it("leaves a chest hit at 85 unless the battle was opened as a trial", () => {
  expect(hit(undefined)).toBe(85);
  expect(parseRifleRule(null)).toBeUndefined();
  expect(parseRifleRule("toString")).toBeUndefined();
  expect(parseRifleRule("one")).toBe("one");
});

it("kills with one chest hit under each trial's own terms", () => {
  expect(hit("one", undefined, 100)).toBe(killingChestHit);
  expect(hit("near", undefined, 29)).toBe(killingChestHit);
  expect(hit("near", undefined, 31)).toBe(85);
  expect(hit("mine")).toBe(killingChestHit);
  expect(hit("mine", undefined, 20, 1)).toBe(85);
});

it("changes only a bolt-action rifle's chest hit", () => {
  expect(hit("one", undefined, 20, 0, 1.0)).toBe(65);
  expect(hit("one", "Lewis Mk I")).toBe(hit(undefined, "Lewis Mk I"));
  expect(hit("one", "SMLE Mk III · AP")).toBe(85);
});

it("says so on the pause page, so nobody takes a trial for the game", () => {
  const g = new Game(new WorldCollision(testYard), true, 3000, 42, undefined, { map: testYard, teamSize: 2 });
  expect(battleHTML(g, "")).not.toContain("Rifle trial");
  tryRifles(g, "near");
  expect(battleHTML(g, "")).toContain("Rifle trial: one chest hit kills within 30 m.");
});
