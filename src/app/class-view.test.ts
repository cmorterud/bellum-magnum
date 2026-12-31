import { expect, it } from "vitest";
import { WorldCollision } from "../collision-world";
import { crushWire } from "../destruction";
import { loadoutIds } from "../loadouts";
import { Game } from "../simulation";
import { abilityLine } from "../class-ability";
import { trenchMap } from "../ypres-map";
import { ClassLine, classViewRules, hurtFriends, wireToCut } from "./class-view";

const battle = () => new Game(new WorldCollision(trenchMap), true, 100, 5, undefined, { map: trenchMap, ambientArtillery: false });
const keys = { interact: "E", emplace: "B", grenade: "G" };

it("outlines the enemy's wire near an engineer until it is cut, and never his own side's", () => {
  const g = battle(),
    p = g.localPlayer,
    enemy = g.map.wireBelts!.find((b) => b.team !== p.team)!,
    own = g.map.wireBelts!.find((b) => b.team === p.team)!;
  Object.assign(p, { x: enemy.x, z: enemy.z });
  expect(wireToCut(g, p)[0].id).toBe(enemy.id);
  expect(wireToCut(g, p).length).toBeLessThanOrEqual(classViewRules.lengths);
  crushWire(g.map, [enemy.id], { x: enemy.x, y: 0, z: enemy.z }, p.team);
  expect(wireToCut(g, p).some((b) => b.id === enemy.id)).toBe(false);
  Object.assign(p, { x: own.x, z: own.z });
  expect(wireToCut(g, p).some((b) => b.team === p.team)).toBe(false);
});

it("puts a medic's cross over hurt friends near him only", () => {
  const g = battle(),
    p = g.localPlayer,
    [mate, far, foe] = [...g.players.filter((q) => q !== p && q.team === p.team).slice(0, 2), g.players.find((q) => q.team !== p.team)!];
  for (const q of [mate, far, foe]) Object.assign(q, { hp: 40, x: p.x + 5, z: p.z });
  far.x = p.x + classViewRules.patient + 5;
  expect(hurtFriends(g, p)).toEqual([mate]);
});

it("says what every class is for in its first lives, and then leaves him alone", () => {
  for (const kit of loadoutIds) expect(abilityLine(kit, keys), kit).toBeTruthy();
  const g = battle(),
    p = g.localPlayer,
    line = new ClassLine();
  g.phase = "playing";
  expect(line.now(g, 0, keys)).toBe(abilityLine(p.loadout!, keys));
  expect(line.now(g, classViewRules.lineMs + 1, keys)).toBe("");
  p.deaths++;
  expect(line.now(g, 20_000, keys)).not.toBe("");
  p.deaths++;
  expect(line.now(g, 40_000, keys)).toBe("");
  p.loadout = "medic";
  expect(line.now(g, 41_000, keys)).toContain("HEAL");
});

it("tells a player who asked to be a third spy why he is not one", () => {
  const g = battle(),
    p = g.localPlayer,
    line = new ClassLine();
  for (const q of g.players.filter((q) => q !== p && q.team === p.team).slice(0, 2)) {
    q.loadout = "spy";
    g.humanPlayerIds.push(q.id);
  }
  expect(line.now(g, 0, keys, "spy")).toBe("YOUR SIDE HAS 2 SPIES ALREADY · YOU ARE A RIFLEMAN");
  expect(line.now(g, classViewRules.lineMs + 1, keys, "spy")).toBe("");
  p.deaths++;
  expect(line.now(g, 20_000, keys, "rifleman")).toBe(abilityLine("rifleman", keys));
});
