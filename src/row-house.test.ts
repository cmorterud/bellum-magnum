import { expect, it } from "vitest";
import { WorldCollision } from "./collision-world";
import { architectureGeometry } from "./architecture-geometry";
import { idle } from "./command";
import { artilleryExplosionProfile, grenadeExplosionProfile, runtimeMap } from "./destruction";
import { kitStory } from "./house-kit";
import { kitStanding } from "./kit-collapse";
import { bodyBlocked, groundHeight, testYard, walkSegment, type MapDefinition } from "./map";
import { pathfind } from "./navigation";
import { buildRow, rowHouseRules, type RowPlacement } from "./row-house";
import { Game } from "./simulation";

const flat = (): MapDefinition => ({
  ...testYard,
  width: 90,
  depth: 90,
  boxes: [],
  buildings: [],
  navigationPoints: [],
  spawn: { blue: { x: -38, z: 0 }, red: { x: 38, z: 0 } },
  sectors: [{ id: "A", name: "A", x: 36, z: 36 }] as MapDefinition["sectors"],
  terrain: {
    bankHeight: 0,
    cellSize: 1,
    columns: 90,
    rows: 90,
    heights: new Float32Array(90 * 90),
    rectangles: [],
    ramps: [],
    lining: [],
    craters: [],
  },
});
const placed = (turns: RowPlacement["turns"] = 0, count = 5) => {
  const map = flat(),
    houses = buildRow(map, { id: "rue", x: 0, z: 0, baseY: 0, count, turns, signs: { 2: "CAFE" } });
  return { map, houses };
};
const scene = (map: MapDefinition) => new Game(new WorldCollision(map), false, 6000, 7, undefined, { map, ambientArtillery: false });
const turned = (turns: number, u: number, v: number) =>
  turns === 0 ? { x: u, z: v } : turns === 1 ? { x: -v, z: u } : turns === 2 ? { x: -u, z: -v } : { x: v, z: -u };

it("keeps a house light, and every piece of it held up", () => {
  const { map, houses } = placed();
  for (const parts of houses) expect(parts.length).toBeLessThanOrEqual(84);
  expect(houses[2].length).toBeLessThanOrEqual(78);
  const ids = map.boxes.map((b) => b.id);
  expect(new Set(ids).size).toBe(ids.length);
  const live = runtimeMap(map);
  for (const building of live.buildings!) {
    const { standing } = kitStanding(live, building.kit!);
    expect(building.kit!.parts.filter((id) => !standing.has(id))).toEqual([]);
  }
});

it("lets a man reach every room from the street, through every door, facing any way", () => {
  for (const turns of [0, 1, 2, 3] as const) {
    const { map } = placed(turns);
    for (const building of map.buildings!) {
      const { doorways, windows } = building.kit!;
      for (let i = 0; i < doorways.length; i += 2)
        expect(walkSegment(doorways[i], doorways[i + 1], map), `${turns} ${building.id} door ${i / 2}`).toBe(true);
      for (const w of windows) expect(bodyBlocked(w.x, w.z, (w.y ?? 0) + (w.y ? 0 : 0.02), 0.3, map), `${building.id} window`).toBe(false);
      const street = { x: building.x + turned(turns, 0, -7).x, z: building.z + turned(turns, 0, -7).z, y: 0 };
      for (const [u, v, level] of [
        [2.2, -3, 0],
        [-0.7, 2.6, 0],
        [0.2, -2.9, 1],
        [0.2, 1.3, 1],
      ]) {
        const p = turned(turns, u, v),
          goal = { x: building.x + p.x, z: building.z + p.z, y: level * kitStory };
        expect(pathfind(street, goal, map).length, `${turns} ${building.id} ${u},${v},${level}`).toBeGreaterThan(0);
      }
    }
  }
}, 60_000);

it("carries a squad from one end of the terrace to the other without the street", () => {
  const { map } = placed();
  // Wall off the street and the yard, so that the only way is indoors.
  const { depth } = rowHouseRules;
  for (const side of [-1, 1]) map.boxes.push({ x: 0, z: side * (depth / 2 + 0.6), w: 60, d: 1, h: 9, kind: "masonry" });
  const from = { x: -14 + 2.2, z: -3, y: 0 },
    to = { x: 14 + 2.2, z: -3, y: 0 };
  const route = pathfind(from, to, map);
  expect(route.length).toBeGreaterThan(0);
  expect(route.some((p) => (p.y ?? 0) > 3)).toBe(true);
  const g = scene(map),
    p = g.players[0];
  Object.assign(p, { ...from, protectedUntil: Infinity });
  let i = 0;
  for (let tick = 0; tick < 1500 && i < route.length; tick++) {
    const next = route[i],
      dx = next.x - p.x,
      dz = next.z - p.z,
      length = Math.hypot(dx, dz);
    if (length < 0.45 && Math.abs(p.y - (next.y ?? groundHeight(next.x, next.z, g.map))) < 0.35) i++;
    else g.step({ ...idle(), x: dx / Math.max(1, length), z: dz / Math.max(1, length) });
  }
  expect(i).toBe(route.length);
}, 60_000);

it("opens a wall to a grenade or a shell without taking the house down", () => {
  const { map } = placed();
  const g = scene(map),
    stage = (id: string) => g.map.destruction!.objects[id].stage,
    kit = g.map.buildings![2].kit!;
  const nudge = { x: 7 + 3.1, y: 1.2, z: -1.5 };
  // Two grenades against the party wall of the house next door open a way in.
  const wall = "row-rue-4-party-e-0-a",
    grenade = { ...grenadeExplosionProfile, damage: 0, craterRadius: 0, craterDepth: 0, terrainReach: 0 };
  for (let n = 0; n < 3; n++) g.explode(nudge, -1, null, grenade);
  expect(stage(wall)).toBe(2);
  expect(g.map.boxes.some((b) => b.id?.startsWith(wall + "~"))).toBe(true);
  // One shell on the front of the café leaves its rear and its floor.
  g.explode({ x: 0, y: 1.5, z: -4.6 }, -1, null, {
    ...artilleryExplosionProfile,
    damage: 0,
    craterRadius: 0,
    craterDepth: 0,
    terrainReach: 0,
  });
  for (let i = 0; i < 70; i++) g.step(idle());
  expect(kit.floors[1].filter((id) => stage(id) !== 2).length).toBeGreaterThanOrEqual(2);
});

it("draws every piece as finite geometry", () => {
  for (const turns of [0, 1] as const) {
    const { map } = placed(turns, 2);
    for (const b of map.boxes)
      for (const stage of [0, 1])
        for (const m of architectureGeometry(b, stage)) expect([...m.positions, ...m.normals].every(Number.isFinite), b.id).toBe(true);
  }
});
