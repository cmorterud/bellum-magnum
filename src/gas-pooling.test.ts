import { test, expect } from "vitest";
import { verdunMap } from "./verdun-map";
import { trenchMap } from "./trench-map";
import { baseGroundHeight, playArea } from "./map";
import { cloudExposure, cloudPatches, gasPoolRules, gasPools, gasShellOffsets, gasShellTarget, type GasCloud } from "./gas";

const cloud = (x: number, z: number, id = 3): GasCloud => ({
  id,
  team: "red",
  actor: 0,
  x,
  z,
  heading: Math.PI / 2,
  landAt: 0,
  endsAt: 100_000,
});
const settled = (c: GasCloud) => gasShellOffsets(c)[0] + (gasPoolRules.settleSeconds + 2) * 30;
const state = (c: GasCloud, tick: number, map = verdunMap) => ({ gas: { clouds: [c], sequence: 1 }, tick, map });

test("phosgene pools only at Verdun, and nowhere else changes", () => {
  expect(gasPools(verdunMap)).toBe(true);
  expect(gasPools(trenchMap)).toBe(false);
  const c = cloud(0, 0);
  for (const p of cloudPatches(c, settled(c), playArea(trenchMap), trenchMap)) expect(p.floor).toBeUndefined();
});

test("runs down off the bank into the trench beside it and fills it, thin on the ground above", () => {
  const bank = verdunMap.terrain!.bankHeight;
  const front = verdunMap.terrain!.trenchLines!.find((l) => l.team === "blue" && l.role === "front")!.sections[1];
  // A shell on the bank 4 m in front of Blue's front trench.
  const c = cloud(front.x + 4, front.z),
    area = playArea(verdunMap),
    first = gasShellTarget(c, 0, area);
  const landed = baseGroundHeight(first.x, first.z, verdunMap);
  const patch = cloudPatches(c, settled(c), area, verdunMap).find((p) => p.index === 0)!;
  expect(patch.floor!).toBeLessThan(landed - 1);
  // In the trench under the gas, breathing it; up on high ground near the edge, much less.
  const inTrench = cloudExposure(state(c, settled(c)), { x: patch.x, z: patch.z })!.strength;
  expect(inTrench).toBeGreaterThan(0.8);
  const high = { x: patch.x + 4, z: patch.z };
  const above = baseGroundHeight(high.x, high.z, verdunMap) - (patch.floor! + gasPoolRules.depth);
  if (above > 0) expect(cloudExposure(state(c, settled(c)), high)?.strength ?? 0).toBeLessThan(inTrench * 0.5);
  expect(bank).toBeGreaterThan(patch.floor!);
});

test("slides off the Souville ridge toward lower ground", () => {
  const c = cloud(-128, 30, 7),
    area = playArea(verdunMap),
    first = gasShellTarget(c, 0, area);
  const patch = cloudPatches(c, settled(c), area, verdunMap).find((p) => p.index === 0)!;
  expect(patch.floor!).toBeLessThan(baseGroundHeight(first.x, first.z, verdunMap) - 0.2);
  // Before it lands nothing has moved; just after, it has hardly begun to.
  const early = cloudPatches(c, gasShellOffsets(c)[0] + 3, area, verdunMap).find((p) => p.index === 0)!;
  expect(Math.hypot(early.x - first.x, early.z - first.z)).toBeLessThan(1);
});

test("a masked soldier fit to fight goes on through pooled gas; bare-faced or badly hurt, he gets out", async () => {
  const { Game } = await import("./simulation");
  const { WorldCollision } = await import("./collision-world");
  const { prepareNavigation } = await import("./navigation");
  const { escapeGas } = await import("./gas");
  const g = new Game(new WorldCollision(verdunMap), true, 5000, 12345, undefined, { map: verdunMap });
  prepareNavigation(g.map);
  const c = cloud(0, 30, 11);
  g.gas.clouds.push(c);
  g.tick = settled(c);
  const patch = cloudPatches(c, g.tick, playArea(verdunMap), verdunMap)[0];
  const p = g.players.find((q) => q.team === "red")!;
  Object.assign(p, { x: patch.x, z: patch.z, hp: 100, gasMask: { worn: true, since: 0, from: 1 } });
  expect(escapeGas(g, p)).toBeNull();
  p.hp = 40;
  expect(escapeGas(g, p)).not.toBeNull();
  Object.assign(p, { hp: 100, gasMask: null, gasEscape: null });
  expect(escapeGas(g, p)).not.toBeNull();
});
