import { describe, expect, it } from "vitest";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import { artilleryReach, artilleryRules, callRadius, observerPost, requestArtillery, sidePosts } from "./artillery";
import { groundHeight, testYard, type MapDefinition } from "./map";
import { observationPosts, opRules, postAt } from "./observation-posts";
import { botArtilleryTarget } from "./bot-guns";
import { trenchMap } from "./trench-map";
import { verdunMap } from "./verdun-map";
import { gallipoliMap } from "./gallipoli-map";
import { botObserverRules, observerBotCommand, observerGoal } from "./bot-observer";
import type { Soldier } from "./sim-types";

const open: MapDefinition = {
  ...testYard,
  width: 320,
  boxes: [],
  spawn: { blue: { x: -120, z: 0 }, red: { x: 120, z: 0 } },
  scoring: "eliminations",
};
function scene(seed = 12345) {
  const g = new Game(new WorldCollision(open), false, 5000, seed, undefined, { map: open });
  g.artillery.readyAt.red = 1e9;
  g.tick = artilleryRules.initialDelay;
  return g;
}
const stand = (g: Game, at: { x: number; z: number }) =>
  Object.assign(g.players[0], { x: at.x, z: at.z, y: groundHeight(at.x, at.z, g.map), protectedUntil: 0 });

describe("observation posts", () => {
  it("keeps a post clear of everything tall, wherever its edges fall", () => {
    const [spawn, enemy] = [open.spawn.blue, open.spawn.red];
    const free = observationPosts({ ...open }, "blue", spawn, enemy);
    // A wall over each spot, longer than any one square it could be filed under.
    const walls = free.map((o, i) => ({ id: `w${i}`, x: o.x + 9, z: o.z, w: 20, d: 1, h: 2, kind: "masonry" as const }));
    const moved = observationPosts({ ...open, boxes: walls }, "blue", spawn, enemy);
    expect(moved).toHaveLength(opRules.perSide);
    for (const o of moved)
      for (const b of walls) expect(Math.abs(o.x - b.x) < b.w / 2 + 1 && Math.abs(o.z - b.z) < b.d / 2 + 1).toBe(false);
  });
  it("finds two posts a side on its own half, behind its front line, from the map alone", () => {
    for (const map of [trenchMap, verdunMap, gallipoliMap])
      for (const team of ["blue", "red"] as const) {
        const own = map.spawn[team],
          enemy = map.spawn[team === "blue" ? "red" : "blue"];
        const posts = observationPosts(map, team, own, enemy);
        expect(posts).toHaveLength(opRules.perSide);
        for (const o of posts) {
          // Nearer its own spawn than the enemy's.
          expect(Math.hypot(o.x - own.x, o.z - own.z)).toBeLessThan(Math.hypot(o.x - enemy.x, o.z - enemy.z));
          expect(o.team).toBe(team);
        }
        expect(Math.hypot(posts[0].x - posts[1].x, posts[0].z - posts[1].z)).toBeGreaterThanOrEqual(opRules.spacing);
        // The same posts every time (cached and deterministic).
        expect(observationPosts(map, team, own, enemy)).toEqual(posts);
      }
    // Trench fronts: never out past the side's own front trench.
    const blue = observationPosts(trenchMap, "blue", trenchMap.spawn.blue, trenchMap.spawn.red);
    const front = trenchMap.terrain!.trenchLines!.filter((l) => l.team === "blue" && l.role === "front").flatMap((l) => l.sections);
    const frontX = front.reduce((t, q) => t + q.x * q.length, 0) / front.reduce((t, q) => t + q.length, 0);
    for (const o of blue) expect(o.x).toBeLessThan(frontX);
  });

  it("takes a map's own posts when it names them, and none where there is no artillery", () => {
    const named: MapDefinition = { ...open, observationPosts: [{ team: "blue", x: -60, z: 10, name: "Church tower" }] };
    expect(observationPosts(named, "blue", named.spawn.blue, named.spawn.red)).toEqual([
      { team: "blue", x: -60, z: 10, name: "Church tower" },
    ]);
    expect(observationPosts({ ...open, artillery: false }, "blue", open.spawn.blue, open.spawn.red)).toEqual([]);
  });

  it("gives the observer at a post longer glasses and a tighter circle", () => {
    const g = scene(),
      p = g.players[0],
      post = sidePosts(g, "blue")[0];
    stand(g, { x: post.x - 20, z: post.z });
    expect(observerPost(g, p)).toBeUndefined();
    expect(artilleryReach(g, p, {})).toBe(artilleryRules.spotRange);
    const mark = { x: post.x + 100, z: 0 };
    expect(callRadius(g, p, {})).toBe(artilleryRules.scatterRadius);
    stand(g, post);
    expect(observerPost(g, p)).toEqual(post);
    expect(artilleryReach(g, p, {})).toBe(opRules.spotRange);
    expect(callRadius(g, p, {})).toBe(opRules.radius);
    // A map call needs no sight of the ground, post or not.
    expect(artilleryReach(g, p, { area: true })).toBe(artilleryRules.mapRange);
    expect(callRadius(g, p, { area: true })).toBe(artilleryRules.mapRadius);
    // Every shell called from the post lands inside its smaller circle.
    for (let seed = 1; seed <= 12; seed++) {
      const h = scene(seed);
      stand(h, post);
      expect(requestArtillery(h, h.players[0], mark)).toBe(true);
      const m = h.artillery.missions[0];
      for (const at of m.impacts) expect(Math.hypot(at.x - mark.x, at.z - mark.z)).toBeLessThanOrEqual(opRules.radius + 0.01);
    }
    // Only on his own side's posts, and only on his feet.
    expect(postAt(sidePosts(g, "red"), p)).toBeUndefined();
    expect(postAt(sidePosts(g, "blue"), { ...p, downed: {} as Soldier["downed"] })).toBeUndefined();
  });

  it("sends one bot a side up to a post, where he stops and watches; an enemy spotter with nothing better calls on him", () => {
    const g = new Game(new WorldCollision(open), true, 5000, 7, undefined, { map: open, humanPlayerIds: [], teamSize: 12 });
    g.tick = Math.max(artilleryRules.initialDelay, botObserverRules.fromTick);
    const goals = g.players.map((q) => observerGoal(g, q));
    const sent = g.players.filter((_, i) => goals[i]);
    expect(sent.map((q) => q.team).sort()).toEqual(["blue", "red"]);
    const watcher = sent.find((q) => q.team === "red")!;
    // The post nearest the middle, clear of the map's edge for a fire mission.
    const post = sidePosts(g, "red").reduce((a, b) => (Math.abs(a.z) <= Math.abs(b.z) ? a : b));
    Object.assign(watcher, { x: post.x, z: post.z, y: groundHeight(post.x, post.z, g.map) });
    expect(observerGoal(g, watcher)).toBeUndefined();
    const c = observerBotCommand(g, watcher, { ...idle(), x: 1, z: 1 });
    expect(c).toMatchObject({ x: 0, z: 0, crouch: true, observing: true });
    watcher.command = c;
    // A blue spotter in reach, with a few men standing nearer, picks the observer.
    const spotter = g.players.find((q) => q.team === "blue" && q !== sent[0])!;
    Object.assign(spotter, { x: post.x - 60, z: post.z, y: groundHeight(post.x - 60, post.z, g.map), protectedUntil: 0 });
    for (const q of g.players.filter((q) => q.team === "red" && q !== watcher).slice(0, 4))
      Object.assign(q, { x: post.x - 15, z: post.z + 20, protectedUntil: 0 });
    for (const q of g.players) q.protectedUntil = 0;
    g.artillery.readyAt.blue = 0;
    while (g.tick % 30 !== spotter.id % 30) g.tick++;
    const target = botArtilleryTarget(g, spotter);
    expect(target).toMatchObject({ x: watcher.x, z: watcher.z });
    // Glasses down, he is one more man, and not worth the strike.
    watcher.command = { ...c, observing: false };
    expect(botArtilleryTarget(g, spotter)).toBeNull();
  });
});
