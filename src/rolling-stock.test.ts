import { describe, expect, it } from "vitest";
import { walkStep } from "./coop/prediction";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import { ctfMap } from "./ctf";
import { runtimeMap } from "./destruction";
import { bodyBlocked, supportHeight, type MapDefinition } from "./map";
import { finishedNavigation, pathfind, prepareNavigation } from "./navigation";
import { railheadMap, railheadRules } from "./railhead-map";
import { mindTheWagons, placeRollingStock, rollingAt, rollingRules, type RollingTrack } from "./rolling-stock";
import { Game } from "./simulation";

const ground = railheadRules.ground;
const west = railheadMap.rollingStock!.find((t) => t.id === "west")!,
  trolley = railheadMap.rollingStock!.find((t) => t.id === "trolley")!;
const scene = (stepTicks: 1 | 0.5 = 1, map: MapDefinition = railheadMap) =>
  new Game(new WorldCollision(map), false, 60 * 480, 7, undefined, { map, ambientArtillery: false, stepTicks });
/** A match just before a track first moves, its wagons where that tick has them. */
const before = (track: RollingTrack, ticks: number, stepTicks: 1 | 0.5 = 1) => {
  const g = scene(stepTicks);
  g.tick = track.first * 30 - ticks;
  placeRollingStock(g.map, g.tick);
  return g;
};
const box = (g: { map: MapDefinition }, id: string) => g.map.boxes.find((b) => b.id === id)!;
const stand = (g: Game, x: number, z: number, y = supportHeight(x, z, g.map, Infinity, 0.45)) =>
  Object.assign(g.players[0], { x, z, y, protectedUntil: 0 });
const run = (g: Game, ticks: number, command = {}) => {
  const events = [];
  for (const end = g.tick + ticks; g.tick < end; ) {
    g.step({ ...idle(), ...command });
    events.push(...g.events);
  }
  return events;
};

describe("the timetable", () => {
  const track: RollingTrack = { id: "t", name: "t", boxes: [], stops: [0, 5, -5], first: 10, every: 20, move: 4 };
  it("stands, whistles, moves and stands again, stop after stop", () => {
    expect(rollingAt(track, 0)).toMatchObject({ offset: 0, moving: false, whistled: false, bound: 5 });
    expect(rollingAt(track, 299)).toMatchObject({ offset: 0, moving: false, whistled: true });
    expect(rollingAt(track, 360)).toMatchObject({ offset: 2.5, moving: true, bound: 5 });
    expect(rollingAt(track, 420)).toMatchObject({ offset: 5, moving: false, bound: -5 });
    expect(rollingAt(track, 899).offset).toBe(5);
    expect(rollingAt(track, 900 + 120).offset).toBe(-5);
    expect(rollingAt(track, 1500 + 120).offset).toBe(0);
  });
  it("never jumps from one tick to the next", () => {
    for (const t of railheadMap.rollingStock!)
      for (let tick = 0; tick < 30 * 400; tick++)
        expect(Math.abs(rollingAt(t, tick + 1).offset - rollingAt(t, tick).offset)).toBeLessThan(0.08);
  });
});

it("rolls a match's own wagons and leaves the map as it was drawn", () => {
  const g = before(west, 0),
    id = west.boxes[0],
    from = box(g, id).z;
  run(g, 130);
  expect(box(g, id).z).toBeCloseTo(from + 6);
  expect(railheadMap.boxes.find((b) => b.id === id)!.z).toBe(from);
});

it("keeps every rake inside the walls and clear of the yard at every stop", () => {
  for (const track of railheadMap.rollingStock!)
    for (const stop of track.stops) {
      const rolls = new Set(railheadMap.rollingStock!.flatMap((t) => t.boxes));
      for (const id of track.boxes) {
        const b = railheadMap.boxes.find((q) => q.id === id)!;
        expect(Math.abs(b.z + stop) + b.d / 2, id).toBeLessThan(railheadRules.yard / 2);
        for (const o of railheadMap.boxes) {
          if (rolls.has(o.id!)) continue;
          const overlap =
            Math.abs(b.x - o.x) < (b.w + o.w) / 2 &&
            Math.abs(b.z + stop - o.z) < (b.d + o.d) / 2 &&
            (b.baseY ?? 0) < (o.baseY ?? 0) + o.h &&
            (o.baseY ?? 0) < (b.baseY ?? 0) + b.h;
          expect(overlap, `${id} at ${stop} and ${o.id}`).toBe(false);
        }
      }
    }
});

for (const stepTicks of [1, 0.5] as const)
  it(`carries a man on a wagon's roof and on the trolley, ${stepTicks} of a tick a step`, () => {
    for (const [track, x, z] of [
      [west, -7, -6.5],
      [trolley, 0.5, 0.5],
    ] as const) {
      const g = before(track, 5, stepTicks),
        p = stand(g, x, z, track === trolley ? ground + railheadRules.trolley.h : undefined);
      const moved = track.stops[1] - track.stops[0];
      run(g, track.move * 30 + 10);
      expect(p.hp).toBe(100);
      expect(p.z).toBeCloseTo(z + moved, 1);
      expect(p.x).toBeCloseTo(x, 5);
    }
  });

it("lets the footbridge scrape a man off a van's roof", () => {
  const g = before(west, 5),
    van = box(g, "railhead-wagon-2-west");
  // The rake sets off south, then comes back north under the bridge.
  g.tick = (west.first + west.every) * 30 - 5;
  placeRollingStock(g.map, g.tick);
  const p = stand(g, -7, van.z - 1);
  run(g, 130);
  expect(p.z).toBeGreaterThan(railheadRules.bridge.width / 2);
  expect(bodyBlocked(p.x, p.z, p.y, 0.4, g.map)).toBe(false);
});

it("runs down a man on the rails, but not one beside them", () => {
  const g = before(west, 5),
    open = box(g, "railhead-wagon-1-west"),
    p = stand(g, -7, open.z + open.d / 2 + 1.2);
  const events = run(g, 120);
  expect(p.hp).toBe(0);
  expect(events.find((e) => e.type === "death")).toMatchObject({ actor: p.id });
  expect(p.recentDamage?.at(-1)?.weapon).toBe("Run down by a wagon");
  const h = before(west, 5),
    q = stand(h, -9.3, open.z + open.d / 2 + 1.2);
  run(h, 120);
  expect(q.hp).toBe(100);
});

it("only pushes a man in the trolley's way", () => {
  const g = before(trolley, 5),
    p = stand(g, 0, 4.5, ground);
  run(g, trolley.move * 30 + 10);
  expect(p.hp).toBe(100);
  expect(bodyBlocked(p.x, p.z, p.y, 0.4, g.map)).toBe(false);
});

it("takes the middle flag along, and leaves the flags of capture the flag alone", () => {
  const g = before(trolley, 0);
  run(g, trolley.move * 30 + 2);
  expect(g.sectors.find((s) => s.id === "C")!.z).toBeCloseTo(8);
  const map = ctfMap(railheadMap),
    h = scene(1, map),
    homes = h.sectors.map((s) => s.z);
  h.tick = trolley.first * 30;
  run(h, trolley.move * 30 + 2);
  expect(h.sectors.map((s) => s.z)).toEqual(homes);
});

it("moves the sight lines and the routes with the wagons", () => {
  const g = before(west, 5);
  prepareNavigation(g.map);
  // The door north of the van at z = 3 is open before the shunt, and shut after.
  const [a, b] = [
    { x: -9, z: -2, y: ground + 1.2 },
    { x: -5, z: -2, y: ground + 1.2 },
  ];
  expect(g.collision.ray(a, b)).toBeGreaterThan(0.99);
  const events = run(g, 130);
  expect(events.filter((e) => e.type === "destruction").map((e) => e.change)).toMatchObject([{ kind: "shunt", rolled: "west" }]);
  expect(g.collision.ray(a, b)).toBeLessThan(0.6);
  for (let i = 0; i < 90; i++) g.step(idle());
  expect(finishedNavigation(g.map)?.revision).toBe(g.map.destruction!.revision);
  const path = pathfind({ x: -10, z: -2, y: ground }, { x: -4, z: -2, y: ground }, g.map);
  expect(path.length).toBeGreaterThan(1);
  for (const at of path) expect(bodyBlocked(at.x, at.z, at.y ?? ground, 0.4, g.map)).toBe(false);
});

it("sends a bot off the rails at the whistle", () => {
  const g = before(west, rollingRules.warning * 30 - 3),
    open = box(g, "railhead-wagon-1-west"),
    p = stand(g, -7.4, open.z + open.d / 2 + 1.5);
  const c = idle();
  mindTheWagons(g, p, c);
  expect(c.x).toBe(-1);
  g.tick -= 300;
  const quiet = idle();
  mindTheWagons(g, p, quiet);
  expect(quiet.x).toBe(0);
});

it("stands a page's wagons where the room has them, and walks its rider along ahead of the room", () => {
  const map = runtimeMap(railheadMap),
    tick = west.first * 30 + 60;
  placeRollingStock(map, tick);
  const wagon = map.boxes.find((b) => b.id === "railhead-wagon-1-west")!;
  expect(wagon.z).toBeCloseTo(-6.5 + 3);
  const g = before(west, -60),
    p = stand(g, -7, box(g, "railhead-wagon-1-west").z),
    ahead = { ...p },
    movement = { tick: g.tick, map: g.map, collision: g.collision, rain: false, rainSince: 0 };
  for (let i = 0; i < 6; i++) walkStep(movement, ahead, idle());
  run(g, 6);
  expect(ahead.z).toBeCloseTo(p.z, 3);
});
