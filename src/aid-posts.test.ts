import { describe, expect, it } from "vitest";
import { advanceAidPosts, aidPostAt, aidPostFor, aidPostRules, aidPostsOpen } from "./aid-posts";
import { battlefields } from "./battlefields";
import { battleModes } from "./battle-modes";
import { WorldCollision } from "./collision-world";
import { blocked, dist, inWire } from "./map";
import { mapTraits } from "./map-traits";
import { Game } from "./simulation";
import { waterDepth } from "./weather";

const battle = (id: string, mode = "default") => {
  const field = battlefields.find((m) => m.id === id)!,
    map = battleModes(field).find((m) => m.id === mode)!.map;
  return new Game(new WorldCollision(map), true, 9000, 5, { difficulty: "regular" }, { map, teamSize: 4 });
};
const fronts = battlefields.filter((m) => mapTraits(m).front).map((m) => m.id);

describe("aid posts", () => {
  it.each(fronts)("stand on clear ground behind every open flag on %s", (id) => {
    const g = battle(id);
    for (const post of g.aidPosts) {
      const flag = g.sectors[post.flag];
      expect(blocked(post.x, post.z, 0.6, g.map) || inWire(post.x, post.z, g.map), `${post.team} ${flag.id}`).toBe(false);
      expect(waterDepth(post, g.map, 1), `${post.team} ${flag.id}`).toBeLessThan(0.1);
      expect(dist(post, flag), `${post.team} ${flag.id}`).toBeGreaterThan(6);
      expect(dist(post, flag)).toBeLessThan(aidPostRules.behind + aidPostRules.search + 1);
    }
    for (const team of ["blue", "red"] as const) {
      expect(aidPostsOpen(g).some((p) => p.team === team)).toBe(true);
      // One for every flag of every phase, or one a side where there are none.
      expect(g.aidPosts.filter((p) => p.team === team).length).toBe(g.offensive ? g.offensive.phases.flat().length : 1);
    }
  });

  it("are not in capture the flag or on the small maps", () => {
    expect(battle("verdun", "ctf").aidPosts).toEqual([]);
    expect(battle("railhead").aidPosts).toEqual([]);
  });

  it("heal their own side's men, once they are out of the fire", () => {
    const g = battle("verdun"),
      post = aidPostsOpen(g).find((p) => p.team === g.localPlayer.team)!,
      p = g.localPlayer,
      foe = g.players.find((q) => q.team !== p.team)!;
    Object.assign(p, { x: post.x + 1, z: post.z, hp: 40, recentDamage: [{ tick: 0 }] });
    Object.assign(foe, { x: post.x - 1, z: post.z, hp: 40 });
    for (g.tick = 1; g.tick < aidPostRules.quietTicks; g.tick++) advanceAidPosts(g);
    expect(p.hp).toBe(40);
    for (; g.tick < aidPostRules.quietTicks + 60 * aidPostRules.healTicks; g.tick++) advanceAidPosts(g);
    expect(p.hp).toBe(100);
    expect(foe.hp).toBe(40);
    p.hp = 50;
    p.x += 30;
    expect(aidPostAt([post], p)).toBeUndefined();
    expect(aidPostFor([post], p)).toBe(post);
  });
});
