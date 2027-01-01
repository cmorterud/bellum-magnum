import { expect, test } from "vitest";
import { botCommand } from "../bot-brain";
import { WorldCollision } from "../collision-world";
import { dist, type MapDefinition } from "../map";
import { Game } from "../simulation";
import { verdunOffensiveMap } from "../verdun-map";
import { commandHive } from "./commander";
import { heldFire, observeStands, type Stand, standingTo, standPlace, standRules } from "./stand";

// Verdun's defence, 40 a side, every man of it already near his flag, with a full line where its own is four men.
const fullLines = () => ({ ...verdunOffensiveMap, offensive: { ...verdunOffensiveMap.offensive!, stand: true as const } });
function defence(map: MapDefinition = fullLines()) {
  const g = new Game(
    new WorldCollision(map),
    true,
    9000,
    7,
    { linkDelayTicks: 0 },
    { map, humanPlayerIds: [], ambientArtillery: false, zeroHour: false },
  );
  const attacker = g.offensive!.attacker,
    team = attacker === "red" ? "blue" : "red";
  const squads = g.tactics!.squads.filter((s) => s.team === team && s.commanded);
  const plan = () => {
    commandHive(g, team, squads);
    for (const s of squads) for (const id of s.members) g.players[id].objective = s.objective;
    return g.picture!.sides[team]!.board!;
  };
  plan();
  for (const s of squads)
    for (const id of s.members) Object.assign(g.players[id], { x: g.sectors[s.objective].x - 4, z: g.sectors[s.objective].z });
  // A line is laid a plan, so every flag has one after a few.
  for (let i = 0; i < 3; i++) plan();
  const stands = [...g.picture!.sides[team]!.board!.stands!.values()];
  const biggest = stands.reduce((a, b) => (b.held.size > a.held.size ? b : a));
  const inPlace = (stand: Stand) => {
    for (const id of stand.held.keys()) Object.assign(g.players[id], standPlace(g, g.players[id])!.at);
  };
  const whistle = (x: number, z: number) => observeStands(g, [{ type: "wave", team: attacker, at: [{ x, z }] }]);
  return { g, attacker, team, plan, stands, biggest, inPlace, whistle };
}

test("a flag's defenders take one line on the enemy's side of it, with a few held back", () => {
  const { g, biggest: stand, attacker } = defence();
  const flag = g.sectors[stand.flag],
    spawn = g.map.spawn[attacker];
  expect(stand.held.size).toBeGreaterThanOrEqual(10);
  expect(new Set(stand.held.values()).size).toBe(stand.held.size);
  expect(stand.back.size).toBeGreaterThanOrEqual(2);
  for (const id of stand.back) expect(stand.held.has(id)).toBe(false);
  for (const id of stand.held.keys()) expect(dist(standPlace(g, g.players[id])!.at, spawn)).toBeLessThan(dist(flag, spawn) + 8);
  // The machine guns stand toward its ends.
  const guns = [...stand.held].filter(([id]) => g.players[id].weapon === "machineGun").map(([, k]) => k);
  const rifles = [...stand.held].filter(([id]) => g.players[id].weapon !== "machineGun").map(([, k]) => k);
  const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
  if (guns.length) expect(mean(guns)).toBeGreaterThan(mean(rifles));
});

test("a plan can keep its lines short", () => {
  const { stands } = defence({ ...verdunOffensiveMap, offensive: { ...verdunOffensiveMap.offensive!, stand: 6 } });
  expect(stands.length).toBeGreaterThan(0);
  for (const stand of stands) expect(stand.held.size).toBeLessThanOrEqual(6);
});

test("at the whistle the line stands to and holds its fire until one enemy is close, then all fire", () => {
  const { g, biggest: stand, inPlace, whistle } = defence();
  inPlace(stand);
  const [a, b] = [...stand.held.keys()].map((id) => g.players[id]);
  expect(standingTo(g, a)).toBe(false);
  expect(heldFire(g, a, 60)).toBe(false);
  const flag = g.sectors[stand.flag];
  whistle(flag.x + stand.facing.x * 200, flag.z + stand.facing.z * 200);
  expect(standingTo(g, a)).toBe(false);
  whistle(flag.x + stand.facing.x * 45, flag.z + stand.facing.z * 45);
  expect(standingTo(g, a)).toBe(true);
  expect(heldFire(g, a, standRules.loose + 5)).toBe(true);
  // A man under fire shoots back.
  b.suppression = 0.5;
  expect(heldFire(g, b, standRules.loose + 5)).toBe(false);
  b.suppression = 0;
  expect(heldFire(g, b, standRules.loose - 1)).toBe(false);
  expect(heldFire(g, a, standRules.loose + 5)).toBe(false);
  g.tick += standRules.standToTicks;
  expect(standingTo(g, a)).toBe(false);
});

test("shells near a man on his place send him to ground there, not off the line", () => {
  const { g, biggest: stand, inPlace } = defence();
  inPlace(stand);
  const p = g.players[[...stand.held.keys()][0]];
  g.tick = p.nextThink = 40;
  botCommand(g, p);
  expect(p.villagePlan?.stand).toBe(true);
  g.artillery.reports = [{ mission: 1, tick: g.tick, at: { x: p.x + 8, z: p.z } }];
  p.target = -1;
  expect(botCommand(g, p)).toMatchObject({ x: 0, z: 0, crouch: true });
  expect(p.artilleryEvade).toBeNull();
});

test("a lost flag ends its stand, and with the enemy on it the nearest go in", () => {
  const { g, plan, biggest: stand, inPlace, attacker } = defence();
  inPlace(stand);
  const flag = g.sectors[stand.flag],
    men = [...stand.held.keys()].map((id) => g.players[id]).filter((p) => p.weapon !== "machineGun");
  flag.contested = true;
  expect(men.filter((p) => !standPlace(g, p))).toHaveLength(standRules.clear);
  flag.contested = false;
  flag.owner = attacker;
  expect(men.every((p) => !standPlace(g, p))).toBe(true);
  expect(plan().stands!.has(stand.flag)).toBe(false);
});
