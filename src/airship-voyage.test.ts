import { describe, expect, it } from "vitest";
import {
  advanceVoyage,
  cloudSight,
  courseOf,
  galleryFire,
  listAt,
  mindTheFire,
  outsideShip,
  voyageCost,
  voyageLine,
  voyageRules,
} from "./airship-voyage";
import { battleEnding } from "./battle-endings";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import type { Vec } from "./engine/vec";
import { sightLimit } from "./night";
import { pathfind, prepareNavigation } from "./navigation";
import { railheadMap } from "./railhead-map";
import { rollingAt } from "./rolling-stock";
import { Game } from "./simulation";
import { zeppelinLevels, zeppelinMap } from "./zeppelin-map";

const { keel, gallery, top } = zeppelinLevels,
  voyage = zeppelinMap.zeppelin!.voyage,
  at = (seconds: number) => Math.round(seconds * 30);
const match = (seconds = 0) => {
  const g = new Game(new WorldCollision(zeppelinMap), true, 20_000, 7, undefined, { map: zeppelinMap });
  g.tick = at(seconds);
  return g;
};

describe("The airship's voyage", () => {
  it("leans one way, then the other, and is level and in the clear between", () => {
    const { first, every, seconds, roll } = voyage.list;
    expect(listAt(zeppelinMap, at(first - 1))).toEqual({ roll: 0, cloud: 0 });
    expect(listAt(zeppelinMap, at(first + seconds / 2))).toEqual({ roll, cloud: 1 });
    expect(listAt(zeppelinMap, at(first + every + seconds / 2))).toEqual({ roll: -roll, cloud: 1 });
    expect(listAt(zeppelinMap, at(first + seconds + 1)).cloud).toBe(0);
    expect(listAt(railheadMap, at(first + 10))).toEqual({ roll: 0, cloud: 0 });
  });

  it("hides men outside in the cloud, and nobody inside", () => {
    const thick = at(voyage.list.first + 10);
    expect(outsideShip(zeppelinMap, { y: top })).toBe(true);
    expect(outsideShip(zeppelinMap, { y: gallery })).toBe(false);
    expect(cloudSight(zeppelinMap, thick, { y: top })).toBe(voyage.list.sight);
    expect(cloudSight(zeppelinMap, thick, { y: top, lastShotAt: thick - 5 })).toBeGreaterThan(voyage.list.sight);
    expect(cloudSight(zeppelinMap, thick, { y: keel })).toBe(Infinity);
    expect(cloudSight(zeppelinMap, 0, { y: top })).toBe(Infinity);
    expect(sightLimit({ map: zeppelinMap, tick: thick }, { x: 0, z: 0, y: top } as Parameters<typeof sightLimit>[1])).toBe(
      voyage.list.sight,
    );
  });

  it("slides the loose crates to the low side while she leans, clear of everything", () => {
    const boxes = zeppelinMap.boxes;
    for (const track of zeppelinMap.rollingStock!) {
      const crate = boxes.find((b) => b.id === track.id)!;
      expect(crate, track.id).toBeDefined();
      for (const seconds of [voyage.list.first, voyage.list.first + voyage.list.every]) {
        const before = rollingAt(track, at(seconds)).offset,
          after = rollingAt(track, at(seconds + voyage.list.seconds)).offset,
          down = Math.sign(listAt(zeppelinMap, at(seconds + 10)).roll);
        if (after !== before) expect(Math.sign(after - before)).toBe(down);
        const z = crate.z + after;
        const into = boxes.filter(
          (b) =>
            b !== crate &&
            !zeppelinMap.rollingStock!.some((t) => t.id === b.id) &&
            Math.abs(b.x - crate.x) < (b.w + crate.w) / 2 - 0.01 &&
            Math.abs(b.z - z) < (b.d + crate.d) / 2 - 0.01 &&
            b.baseY! < crate.baseY! + crate.h - 0.01 &&
            b.baseY! + b.h > crate.baseY! + 0.01,
        );
        expect(
          into.map((b) => b.id),
          track.id,
        ).toEqual([]);
      }
    }
  });

  it("burns whoever stands in the gallery fire, and nobody below it, above it or on a mission", () => {
    const { first, seconds } = voyage.fire;
    expect(galleryFire(match(first - voyageRules.smoke - 1))).toBeUndefined();
    expect(galleryFire(match(first - 2))).toMatchObject({ alight: false });
    expect(galleryFire(match(first + seconds + 1))).toBeUndefined();
    const g = match(first + 5);
    expect(galleryFire(g)).toMatchObject({ alight: true });
    g.mission = { tally: {} } as unknown as Game["mission"];
    expect(galleryFire(g)).toBeUndefined();
    g.mission = null as unknown as Game["mission"];
    const [inIt, below, above] = g.players;
    for (const [p, y] of [
      [inIt, gallery],
      [below, keel],
      [above, top],
    ] as const)
      Object.assign(p, { x: 0, z: 0, y, protectedUntil: 0 });
    for (let i = 0; i < 30; i++) {
      advanceVoyage(g);
      g.tick++;
    }
    expect(inIt.hp).toBeLessThan(100 - voyageRules.burn * 0.8);
    expect(below.hp).toBe(100);
    expect(above.hp).toBe(100);
    expect(g.fires.list.length).toBeGreaterThan(0);
  });

  it("sends bots round the fire, and out of it", () => {
    prepareNavigation(zeppelinMap);
    const g = match(voyage.fire.first + 5),
      from = { x: -20, z: 0, y: gallery },
      to = { x: 20, z: 0, y: gallery };
    const through = (path: Vec[]) =>
      path.some((b, i) => {
        const a = i ? path[i - 1] : from;
        return [0, 0.25, 0.5, 0.75, 1].some((k) => {
          const x = a.x + (b.x - a.x) * k,
            y = (a.y ?? 0) + ((b.y ?? 0) - (a.y ?? 0)) * k;
          return Math.abs(x) < 5 && Math.abs(y - gallery) < 0.5;
        });
      });
    expect(through(pathfind(from, to, zeppelinMap))).toBe(true);
    advanceVoyage(g);
    const round = pathfind(from, to, g.map, false, voyageCost(g));
    expect(round.length).toBeGreaterThan(0);
    expect(through(round)).toBe(false);
    const p = g.players[9],
      c = { ...idle(), x: 1 };
    Object.assign(p, { x: -3, z: 0, y: gallery });
    mindTheFire(g, p, c);
    expect(c.x).toBe(-1);
    Object.assign(p, { x: voyage.fire.x0 - 1 });
    Object.assign(c, { x: 1 });
    mindTheFire(g, p, c);
    expect(c.x).toBe(0);
  });

  it("steers for whoever is ahead, and all the way once it is decided", () => {
    const g = match();
    expect(courseOf(g, 300)).toBe(0);
    g.scores.blue = 30;
    expect(courseOf(g, 300)).toBeCloseTo(1 / 3);
    g.scores.red = 300;
    expect(courseOf(g, 300)).toBe(-1);
    g.phase = "ended";
    g.winner = "blue";
    expect(courseOf(g, 300)).toBe(1);
  });

  it("says what is coming, and how it ended", () => {
    const said = (seconds: number) => voyageLine(match(seconds));
    expect(said(60)).toBeUndefined();
    expect(said(voyage.list.first + 1)).toMatch(/CLOUDS/);
    expect(said(voyage.fire.first - 3)).toMatch(/IN 3$/);
    expect(said(voyage.fire.first + 1)).toMatch(/GO ROUND/);
    expect(battleEnding(zeppelinMap, "blue")!.title).toMatch(/French field/);
    expect(battleEnding(zeppelinMap, "red")!.title).toMatch(/Germany/);
    expect(battleEnding(zeppelinMap, "draw")!.title).toMatch(/Germany/);
  });
});
