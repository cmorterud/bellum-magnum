import { expect, it } from "vitest";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import { artilleryExplosionProfile, grenadeExplosionProfile, replayDestruction, type DestructionChange } from "./destruction";
import { testYard, type Box, type MapDefinition } from "./map";
import { buildRow } from "./row-house";
import { rowPanel } from "./row-presets";
import { Game } from "./simulation";
import { presetPlan } from "./wall-presets";

// Three houses side by side, facing each way in turn.
const terrace = (turns: 0 | 1 | 2 | 3 = 0) => {
  const map: MapDefinition = {
    ...testYard,
    width: 80,
    depth: 80,
    boxes: [],
    buildings: [],
    navigationPoints: [],
    sectors: [],
    spawn: { blue: { x: -35, z: 0 }, red: { x: 35, z: 0 } },
  };
  buildRow(map, { id: "t", x: 0, z: 0, baseY: 0, count: 3, turns });
  return new Game(new WorldCollision(map), false, 6000, 5, undefined, { map, ambientArtillery: false, teamSize: 2, presetWalls: true });
};
const blast = (p: typeof grenadeExplosionProfile) => ({ ...p, damage: 0, craterRadius: 0, craterDepth: 0, terrainReach: 0 });
const objects = (g: Game) => g.map.destruction!.objects;
const pieces = (g: Game, id: string) => g.map.boxes.filter((b) => b.id?.startsWith(id + "~"));
/** Breaks one wall by a burst on it, `along` from its middle and `up` its height. */
function hit(g: Game, id: string, { along = 0.1, up = 0.4, shell = false } = {}) {
  const b = objects(g)[id].original,
    alongX = b.w > b.d,
    length = alongX ? b.w : b.d,
    off = Math.min(b.w, b.d) / 2 + 0.06;
  objects(g)[id].hp = 1;
  // From the other side where something stands in the way.
  for (const side of [1, -1])
    if (objects(g)[id].stage !== 2)
      g.explode(
        { x: b.x + (alongX ? along * length : side * off), y: b.baseY! + up * b.h, z: b.z + (alongX ? side * off : along * length) },
        -1,
        null,
        blast(shell ? artilleryExplosionProfile : grenadeExplosionProfile),
      );
}
const span = (b: Box) => (b.w > b.d ? b.w : b.d);
const area = (list: Box[]) => list.reduce((n, b) => n + Math.round(b.w * b.d * b.h * 1e4), 0) / 1e4;
const wallsOf = (g: Game, house = 2) =>
  Object.values(objects(g))
    .map((o) => o.original)
    .filter((b) => rowPanel(b) && b.id!.startsWith(`row-t-${house}-`));

it("leaves part of every wall of a house, inside where the wall stood and with a hole in it", () => {
  for (const turns of [0, 1] as const)
    for (const shell of [false, true])
      for (const { id } of wallsOf(terrace(turns))) {
        const g = terrace(turns),
          wall = objects(g)[id!].original;
        hit(g, id!, { shell, along: -0.2 });
        const left = pieces(g, id!);
        // The thin wall upstairs goes down with the floor it stood on.
        if (wall.kind === "wood" && wall.supports!.every((s) => objects(g)[s].stage === 2)) continue;
        expect(left.length, id).toBeGreaterThan(0);
        for (const p of left)
          for (const [q, size] of [
            ["x", "w"],
            ["z", "d"],
          ] as const) {
            expect(p[size], id).toBeGreaterThan(0.05);
            expect(Math.abs(p[q] - wall[q]) + p[size] / 2, id).toBeLessThan(wall[size] / 2 + 0.001);
          }
        for (const p of left) {
          expect(p.baseY!, id).toBeGreaterThan(wall.baseY! - 0.001);
          expect(p.baseY! + p.h, id).toBeLessThan(wall.baseY! + wall.h + 0.001);
        }
        expect(area(left) / area([wall]), id).toBeLessThan(0.86);
      }
});

it("opens the wall between two houses to walk through, and to climb through where it was hit high", () => {
  const g = terrace(),
    id = "row-t-2-party-e-0-a";
  expect(rowPanel(objects(g)[id].original)).toBe(true);
  hit(g, id, { along: 0.1 });
  const at = objects(g)[id].original,
    solid = (z: number, y: number) => pieces(g, id).some((b) => Math.abs(b.z - z) < b.d / 2 && y > b.baseY! && y < b.baseY! + b.h);
  const z = at.z + 0.1 * at.d;
  expect([0.3, 1, 1.9, 3].map((y) => solid(z, at.baseY! + y))).toEqual([false, false, false, true]);
  const high = terrace();
  hit(high, id, { along: 0.1, up: 0.6 });
  expect(high.map.destruction!.presets![id].form).toBeDefined();
  expect(pieces(high, id).some((b) => b.baseY === at.baseY && b.h === 1 && b.d === at.d)).toBe(true);
});

it("keeps the corner of the row and makes a broken window a way in", () => {
  const g = terrace(),
    corner = "row-t-1-front-0-pier-0",
    b = objects(g)[corner].original;
  hit(g, corner, { along: -0.4 });
  const outer = Math.min(...pieces(g, corner).map((p) => p.x - p.w / 2));
  expect(outer).toBeCloseTo(b.x - b.w / 2);
  const sill = "row-t-3-front-0-sill-0";
  hit(g, sill);
  expect(pieces(g, sill).map((p) => [span(p), p.h])).toEqual([[1.25, presetPlan.sill.stays]]);
  expect(g.map.destruction!.breaches).toContainEqual({ x: objects(g)[sill].original.x, z: objects(g)[sill].original.z, nx: 0, nz: 1 });
});

it("makes the same pieces on a page replaying the changes, and brings them down with the house", () => {
  const server = terrace(2),
    page = terrace(2),
    all: DestructionChange[] = [];
  const take = () => {
    for (const e of server.events) if (e.type === "destruction" && !all.includes(e.change)) all.push(e.change);
  };
  for (const [i, b] of wallsOf(server).entries()) {
    if (objects(server)[b.id!].stage === 2) continue;
    hit(server, b.id!, { along: ((i * 7) % 9) / 10 - 0.4, up: ((i * 5) % 9) / 10, shell: i % 4 === 0 });
    take();
  }
  for (let i = 0; i < 120; i++) {
    server.step(idle());
    take();
  }
  const left = (g: Game) =>
    g.map.boxes
      .filter((b) => b.architecture?.fragment)
      .map((b) => JSON.stringify([b.id, b.x, b.z, b.w, b.d, b.h, b.baseY, b.architecture!.preset]))
      .sort();
  for (const c of all) expect(replayDestruction(page.map, JSON.parse(JSON.stringify(c)) as DestructionChange)).toBe(true);
  expect(left(page)).toEqual(left(server));
  // Every wall of the middle house has broken: it is down, and nothing of its walls hangs in the air.
  expect(server.map.boxes.filter((b) => b.id?.startsWith("row-t-2-") && b.architecture?.preset)).toEqual([]);
});
