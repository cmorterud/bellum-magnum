import { expect, it } from "vitest";
import { ambushing, ambushPosts, ambushRules, holdsFire, planAmbush } from "./ambush";
import { advanceLanes } from "./offensive-lanes";
import { villageOffensiveMap as map } from "./village-map";
import { blocked, dist, groundHeight } from "./map";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import { pathfind } from "./navigation";

const battle = () => {
  const g = new Game(new WorldCollision(map), true, 9000, 7, undefined, {
    map,
    teamSize: 24,
    humanPlayerIds: [],
    ambientArtillery: false,
  });
  // The railway bridge falls.
  g.sectors[0].owner = "red";
  g.sectors[0].control = -1;
  advanceLanes(g.offensive!.lanes!, g.sectors, "red", g.tick);
  return g;
};
const route = (g: Game) => (a: { x: number; z: number }, b: { x: number; z: number }) => pathfind(a, b, g.map, true);

it("finds places to wait along every lane's way through the town, out of sight of the flag that fell", () => {
  const g = battle();
  for (const lane of g.offensive!.lanes!)
    for (let i = 1; i < lane.flags.length; i++) {
      const from = g.sectors[lane.flags[i - 1]],
        posts = ambushPosts(g, from, g.sectors[lane.flags[i]]);
      expect(posts.length, `${from.name} on`).toBeGreaterThanOrEqual(5);
      for (const post of posts) {
        expect(dist(post, from)).toBeGreaterThanOrEqual(ambushRules.near);
        if (!post.building) expect(blocked(post.x, post.z, 0.6, map)).toBe(false);
      }
    }
});

it("sends one defender in three to wait, lets the enemy come close, and has him slip away once he has fired", () => {
  const g = battle(),
    next = g.offensive!.lanes![0].flags[1],
    men = g.players.filter((p) => p.team === "blue").slice(0, 9);
  men.forEach((p, i) =>
    Object.assign(p, { x: 58, z: -44 + i, y: groundHeight(58, -44 + i, map), objective: next, path: [], villagePlan: null }),
  );
  // One a tick, as the route searches are shared out.
  for (const p of men) {
    planAmbush(g, p, route(g));
    g.tick++;
  }
  const sent = men.filter(ambushing);
  expect(sent.length).toBeGreaterThan(0);
  expect(sent.every((p) => p.teamIndex % ambushRules.every === ambushRules.slot)).toBe(true);
  const [p] = sent;
  expect(p.path.length).toBeGreaterThan(0);
  expect(holdsFire(p, ambushRules.spring + 5)).toBe(true);
  expect(holdsFire(p, ambushRules.spring - 5)).toBe(false);
  p.lastShotAt = g.tick;
  expect(planAmbush(g, p, route(g))).toBe(true);
  expect(holdsFire(p, 60)).toBe(false);
  g.tick += ambushRules.fightTicks + 1;
  expect(planAmbush(g, p, route(g))).toBe(false);
  expect(ambushing(p)).toBe(false);
  // The attackers never lie in wait.
  const red = g.players.find((q) => q.team === "red" && q.teamIndex % ambushRules.every === ambushRules.slot)!;
  red.objective = next;
  expect(planAmbush(g, red, route(g))).toBe(false);
});
