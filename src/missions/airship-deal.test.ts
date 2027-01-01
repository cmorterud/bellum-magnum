import { describe, expect, it } from "vitest";
import { galleryFire } from "../airship-voyage";
import { everyField } from "../battlefields";
import { WorldCollision } from "../collision-world";
import { idle, type Command } from "../command";
import { pathfind } from "../navigation";
import { Game } from "../simulation";
import { zeppelinLevels } from "../zeppelin-map";
import "./all";
import { deal, dealPosts, doors, luck, posts, taskIds, taskPlaces, type TaskId } from "./airship-deal";
import { carOf, jobRules, jobs, looseCars, wayToJob } from "./airship-jobs";
import { taskRules } from "./airship-tasks";
import { dist, type V3 } from "../engine/vec";
import { wayTo } from "../stairways";
import { apart, enemies } from "./crew";
import { missionMap, missionOf, supportsMission } from "./scripts";
import type { Post } from "./types";

const map = missionMap(everyField.find((m) => supportsMission(m) && missionOf(m) === "airship")!);
const begin = (seed: number) => {
  const g = new Game(
    new WorldCollision(map),
    true,
    14400,
    seed,
    { difficulty: "regular" },
    { map, humanPlayerIds: [0], humanTeam: "blue" },
  );
  g.commandOverride = () => idle();
  g.mission!.tally.ride = -1e5;
  step(g, 2);
  return g;
};
const step = (g: Game, ticks: number, command: Partial<Command> = {}) => {
  for (let i = 0; i < ticks; i++) {
    for (const p of enemies(g)) if (p.id !== g.mission!.tally.officer && p.hp > 0) g.damage(p, 999, 0, null);
    g.stepPlayers(new Map([[0, { ...idle(), yaw: g.players[0].yaw, ...command }]]));
  }
};
const goal = (g: Game, id: string) => g.mission!.goals.find((q) => q.id === id)!;
const stand = (g: Game, at: { x: number; y: number; z: number }) =>
  Object.assign(g.players[0], { x: at.x, y: at.y, z: at.z, vx: 0, vz: 0, fall: null, hop: null, mantle: null });
/** A run that has this job in it. */
const withTask = (id: TaskId) => {
  for (let seed = 1; seed < 60; seed++) {
    const g = begin(seed);
    if (g.mission!.goals.some((q) => q.id === id)) return g;
  }
  throw Error(`no run with ${id}`);
};

describe("what differs between runs of Burn the Airship", () => {
  it("deals the same from the same seed, and something else from the next", () => {
    const dealt = (seed: number) => JSON.stringify(deal(9, 2, luck(seed / 4294967296)));
    expect(dealt(5)).toBe(dealt(5));
    expect(new Set(Array.from({ length: 40 }, (_, i) => dealt(i + 1))).size).toBe(40);
    const runs = Array.from({ length: 60 }, (_, i) => deal(9, 2, luck((i + 1) / 4294967296)));
    expect(new Set(runs.map((r) => r.car)).size).toBe(2);
    expect(new Set(runs.flatMap((r) => r.tasks.map((t) => t.id)))).toEqual(new Set(taskIds));
    expect(
      new Set(
        runs.map((r) =>
          r.tasks
            .map((t) => t.id)
            .sort()
            .join(),
        ),
      ).size,
    ).toBe(6);
  });

  it("spreads the watch over the whole of her, one man to a place, and the officer to none of theirs", () => {
    for (let seed = 1; seed < 40; seed++) {
      const { posts: stood, round } = deal(12, 2, luck(seed / 4294967296));
      expect(new Set([...stood, ...round]).size).toBe(12 + 4);
      for (const part of Object.values(posts)) expect(stood.filter((at) => part.includes(at)).length).toBe(3);
    }
    expect(dealPosts(7, luck(0.3))).toHaveLength(7);
  });

  it("puts every man, job and way in where it can be walked to", () => {
    const g = begin(1),
      from: Post = { x: -46, y: zeppelinLevels.top, z: -1.2 };
    for (const at of [...Object.values(posts).flat(), ...doors, ...Object.values(taskPlaces).flat()]) {
      const way = pathfind(from, at, g.map, true),
        end = way[way.length - 1] as Post | undefined;
      expect(end && apart({ ...end, y: end.y ?? at.y }, at), JSON.stringify(at)).toBeLessThan(1.8);
      stand(g, at);
      step(g, 20);
      expect(apart(g.players[0], at), JSON.stringify(at)).toBeLessThan(0.35);
    }
  });

  it("tears off whichever engine car it is, and leaves the other", () => {
    const seen = new Set<number>();
    for (let seed = 1; seen.size < 2; seed++) {
      const g = begin(seed),
        which = g.mission!.tally.car;
      if (seen.has(which)) continue;
      seen.add(which);
      stand(g, goal(g, "car"));
      step(g, jobRules.plantTicks + 2, { interact: true });
      stand(g, { x: 0, y: 0, z: 0 });
      step(g, jobRules.fuseTicks + 2);
      const left = (car: (typeof looseCars)[number]) => g.map.boxes.filter((b) => car.parts.test(b.id ?? "")).length;
      expect(left(carOf(g.mission!))).toBe(0);
      expect(left(looseCars[1 - which])).toBeGreaterThan(8);
    }
  });

  it("has the officer carry the key about until he is shot, and leaves it where he fell", () => {
    const g = withTask("key"),
      man = g.players[g.mission!.tally.officer];
    stand(g, man);
    step(g, taskRules.keyTicks + 10, { interact: true });
    expect(goal(g, "key").done).toBe(false);
    stand(g, { x: -58, y: zeppelinLevels.top, z: -1 });
    Object.assign(man, { x: 0, y: 0, z: 0 });
    step(g, 1);
    expect(apart(goal(g, "key"), man)).toBeLessThan(0.2);
    g.damage(man, 999, 0, null);
    step(g, 5);
    stand(g, goal(g, "key"));
    step(g, taskRules.keyTicks + 3, { interact: true });
    expect(goal(g, "key").done).toBe(true);
  });

  it("marks the way from the top of her to every job, a stair at a time", () => {
    const places = new Map<string, V3>();
    for (let seed = 1; seed < 40; seed++) for (const q of jobs(deal(9, 2, luck(seed / 4294967296)))) places.set(`${q.id} ${q.x} ${q.z}`, q);
    expect(places.size).toBeGreaterThan(6);
    for (const [name, q] of places) {
      // Where the ride sets him down.
      let at: V3 = { x: -44.6, y: zeppelinLevels.top, z: 1.2 };
      expect(wayToJob(q as never, at), name).toBeDefined();
      for (let stairs = 0; ; stairs++) {
        const next = wayToJob(q as never, at);
        if (!next) break;
        expect(stairs, name).toBeLessThan(5);
        // He is never sent through a floor: the mark is on his own.
        expect(Math.abs(next.y - at.y), name).toBeLessThan(0.5);
        const ends = map.stairways!.flatMap((s) => [
          { from: s.foot, to: s.head },
          { from: s.head, to: s.foot },
        ]);
        at = ends.reduce((a, b) =>
          dist(b.from, next) + 9 * Math.abs(b.from.y - next.y) < dist(a.from, next) + 9 * Math.abs(a.from.y - next.y) ? b : a,
        ).to;
      }
      // No stair left between him and it.
      expect(wayTo(map, at, q).stair, name).toBeUndefined();
    }
  });

  it("burns the petrol in the keel for a while, and whoever stands in it", () => {
    const g = withTask("fuel");
    stand(g, goal(g, "fuel"));
    step(g, taskRules.fuelTicks + 2, { interact: true });
    expect(galleryFire(g)).toBeUndefined();
    step(g, taskRules.runs + 2);
    expect(galleryFire(g)?.alight).toBe(true);
    step(g, 45);
    expect(g.players[0].hp).toBeLessThan(80);
    g.players[0].hp = 100;
    // By the gallery over it he is let be.
    stand(g, { x: goal(g, "fuel").x, y: zeppelinLevels.gallery, z: 0 });
    step(g, 45);
    expect(g.players[0].hp).toBe(100);
    step(g, 45 * 30);
    expect(galleryFire(g)).toBeUndefined();
  });
});
