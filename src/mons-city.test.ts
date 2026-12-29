import { expect, it } from "vitest";
import { architectureGeometry } from "./architecture-geometry";
import { WorldCollision } from "./collision-world";
import { artilleryExplosionProfile } from "./destruction";
import { flagContains } from "./domination";
import { groundHeight, type Box } from "./map";
import { Game } from "./simulation";
import { pathfind } from "./navigation";
import { citySites } from "./mons-city";
import { villageMap } from "./village-map";

const scene = () =>
  new Game(new WorldCollision(villageMap), false, 3600, 12345, undefined, { map: villageMap, humanPlayerIds: [], ambientArtillery: false });
const top = (b: Box) => (b.baseY ?? 0) + b.h;

it("is a city: some forty houses to fight through between the canal and the town hall, a third of the ground built on, and light enough to play", () => {
  const houses = villageMap.buildings!.filter((b) => b.kit!.plan === "row-house");
  expect(houses.length).toBeGreaterThanOrEqual(36);
  // Every one of them has a street door and a yard door, and an upstairs.
  for (const h of houses) {
    expect(h.kit!.entrances.length, h.id).toBeGreaterThanOrEqual(2);
    expect(h.kit!.routes[1].length, h.id).toBeGreaterThan(0);
  }
  const shells = villageMap.boxes.filter((b) => b.id!.startsWith("shell-") && b.id!.endsWith("-front")).length;
  const built = (villageMap.buildings!.reduce((a, b) => a + b.w * b.d, 0) + shells * 63) / (213 * 158);
  expect(built).toBeGreaterThan(0.26);
  expect(villageMap.boxes.length).toBeLessThan(5200);
  expect(new Set(villageMap.boxes.map((b) => b.id)).size).toBe(villageMap.boxes.length);
});
it("stands every flag back from the water inside its own hall, with more than one way in", () => {
  for (const s of Object.values(citySites)) {
    const b = villageMap.buildings!.find((b) => b.flag === s.id)!;
    expect(Math.abs(s.x - b.x) < b.w / 2 && Math.abs(s.z - b.z) < b.d / 2, s.name).toBe(true);
    expect(b.kit!.entrances.length, s.name).toBeGreaterThanOrEqual(2);
  }
});
it("cuts every long view down the streets with barricades, trams and stalls", () => {
  const g = scene(),
    eye = 2.4 + 1.6,
    // How far a man standing at (x, z) sees along (dx, dz).
    view = (x: number, z: number, dx: number, dz: number) =>
      // As far as the edge of the town.
      Math.min(dx ? x + 126 : z + 78, 200 * g.collision.ray({ x, y: eye, z }, { x: x + dx * 200, y: eye, z: z + dz * 200 }));
  let longest = 0;
  for (const z of [-3, 0, 3]) for (let x = 60; x > -34; x -= 6) longest = Math.max(longest, view(x, z, -1, 0));
  expect(longest).toBeLessThan(115);
  for (const z of [-41.5, 41.5]) for (let x = 70; x > -120; x -= 6) expect(view(x, z, -1, 0), `${x},${z}`).toBeLessThan(90);
  for (const x of [49.5, 9.5, -33.5]) for (let z = 74; z > -74; z -= 6) expect(view(x, z, 0, -1), `${x},${z}`).toBeLessThan(90);
});
it("lets a squad go upstairs in the houses and halls from the street", () => {
  const g = scene();
  for (const id of ["quay-1-n-1", "clerc-1-s-2", "church"]) {
    const b = g.map.buildings!.find((b) => b.id === id)!,
      up = b.kit!.windows.find((w) => w.level === 1)!,
      door = b.kit!.entrances[0];
    const route = pathfind({ x: door.x, z: door.z, y: groundHeight(door.x, door.z, g.map) }, up, g.map);
    expect(route.length, id).toBeGreaterThan(1);
    expect(route.at(-1)!.y, id).toBeGreaterThan(5);
  }
});
it("draws every hall, shell and piece of street furniture from a bounded mesh", () => {
  const seen = new Set<string>();
  for (const b of villageMap.boxes) {
    const a = b.architecture;
    if (!a || !/^(shell|hall|village)-/.test(b.id!)) continue;
    const key = [a.part, a.feature, a.style, !!a.facade, a.opening].join();
    if (seen.has(key)) continue;
    seen.add(key);
    for (const m of architectureGeometry(b, 0)) {
      expect(m.positions.every(Number.isFinite), b.id).toBe(true);
      expect(m.indices.length / 3, b.id).toBeLessThan(2500);
    }
  }
  expect(seen.size).toBeGreaterThan(20);
});
it("shells the front off a closed house and brings its roof down after it", { timeout: 30_000 }, () => {
  const g = scene(),
    front = g.map.boxes.find((b) => b.id === "shell-quay-2-n-1-front")!,
    back = g.map.boxes.find((b) => b.id === "shell-quay-2-n-1-back")!;
  for (const b of [front, back])
    for (let i = 0; i < 4; i++) g.explode({ x: b.x, y: 3, z: b.z - 1 }, -1, null, { ...artilleryExplosionProfile, damage: 0 });
  for (let i = 0; i < 90; i++) g.step(undefined as never);
  expect(g.map.destruction!.objects[front.id!].stage).toBe(2);
  expect(g.map.boxes.some((b) => b.id!.startsWith("shell-quay-2-n-1-roof") && top(b) > 6)).toBe(false);
});
it("holds a flag from the floor it stands on", () => {
  const g = scene();
  const church = g.sectors.find((s) => s.name === "Church")!;
  expect(flagContains(g, { x: church.x, z: church.z, y: 2.42 }, church)).toBe(true);
});
