import { expect, it } from "vitest";
import { answersTo, classHintRules, ClassHints } from "./class-hint";
import type { Game } from "./simulation";
import type { Soldier } from "./sim-types";
import { battlefields } from "./battlefields";
import { weaponStats } from "./weapon-stats";

const spring = battlefields.find((m) => m.id === "spring-offensive")!;
const gun = weaponStats.find((w) => w.role === "emplaced")!.name,
  rifle = weaponStats.find((w) => w.role === "rifle")!.name;

function scene(tanks = true, map = spring) {
  const killer = { id: 1, team: "red", hp: 100 } as Soldier,
    p = { id: 0, team: "blue", faction: "british", hp: 0, deaths: 0, x: 0, z: 0 } as unknown as Soldier;
  const g = { map, players: [p, killer], tanks: { enabled: tanks } } as unknown as Game;
  const die = (kind: string, weapon: string, distance: number) => {
    p.deaths++;
    p.lastDeath = { kind, weapon, distance, source: 1 } as Soldier["lastDeath"];
  };
  return { g, p, killer, die, hints: new ClassHints() };
}

it("answers a tank with the anti-tank rifle, whatever its crew fired, and holds the line still until he takes it", () => {
  const { g, p, killer, die, hints } = scene();
  killer.tank = 0;
  die("bullet", rifle, 20);
  expect(hints.of(g, p, "rifleman", false)?.kit).toBe("antiTank");
  // The tank is gone while he reads: the same line.
  killer.tank = undefined;
  expect(hints.of(g, p, "rifleman", false)?.kit).toBe("antiTank");
  expect(hints.of(g, p, "antiTank", false)).toBeUndefined();
});

it("never names a kit he can't have, or the class he has", () => {
  const off = scene(false);
  off.die("grenade", "Tank gun", 40);
  expect(off.hints.of(off.g, off.p, "rifleman", false)?.kit).toBe("sapper");
  const sniper = scene();
  sniper.die("bullet", rifle, classHintRules.far + 20);
  expect(sniper.hints.of(sniper.g, sniper.p, "periscope", false)).toBeUndefined();
  expect(answersTo({ report: { kind: "redeploy", weapon: "Redeploy" }, byTank: true, wounded: 9 })).toEqual([]);
});

it("suggests the mortar for a machine gun, the medic among the wounded and the sniper for a far shot", () => {
  const first = (weapon: string, distance: number, wounded = 0) =>
    answersTo({ report: { kind: "bullet", weapon, distance }, byTank: false, wounded })[0]?.kit;
  expect(first(gun, 60)).toBe("mortar");
  expect(first(rifle, 20, classHintRules.wounded)).toBe("medic");
  expect(first(rifle, classHintRules.far + 1)).toBe("marksman");
  expect(first(rifle, 40)).toBeUndefined();
  expect(first(rifle, classHintRules.near - 1)).toBe("assault");
});

it("says each only a couple of times a battle, and leaves a newcomer his advice unless a tank did it", () => {
  const { g, p, die, hints } = scene();
  const far = () => {
    die("bullet", rifle, 100);
    return hints.of(g, p, "rifleman", false)?.kit;
  };
  expect([far(), far(), far()]).toEqual(["marksman", "marksman", undefined]);
  const fresh = scene();
  fresh.die("bullet", rifle, 100);
  expect(fresh.hints.of(fresh.g, fresh.p, "rifleman", true)).toBeUndefined();
  fresh.die("grenade", "Tank gun", 100);
  expect(fresh.hints.of(fresh.g, fresh.p, "rifleman", true)?.kit).toBe("antiTank");
});
