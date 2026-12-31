// A bot as the enemy's spy (src/bot-spy.ts), and how a player can tell.
import { expect, it } from "vitest";
import { spyNews } from "./app/spy-view";
import { botCommand } from "./bot-brain";
import { botsSpy, botSpyRules, postSpies } from "./bot-spy";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import { equipLoadout, factionFor } from "./loadouts";
import { groundHeight, walkSegment, type MapDefinition } from "./map";
import { railheadMap } from "./railhead-map";
import { Game } from "./simulation";
import type { Event, Soldier } from "./sim-types";
import { betrays } from "./spy";
import { trenchMap } from "./ypres-map";

const battle = (teamSize: number, map: MapDefinition = trenchMap) => {
  const g = new Game(new WorldCollision(map), true, 100_000, 5, undefined, { map, teamSize, ambientArtillery: false }),
    events: Event[] = [];
  const emit = g.emit.bind(g);
  g.emit = (e: Event) => {
    events.push(e);
    emit(e);
  };
  return { g, events };
};
const put = (g: Game, q: Soldier, x: number, z: number, yaw = 0) =>
  Object.assign(q, { x, z, y: groundHeight(x, z, g.map), vx: 0, vy: 0, vz: 0, yaw, protectedUntil: 0 });

it("sends one fallen rifleman of a side back as a spy, none beside a player who is one, and none on Railhead", () => {
  expect(botsSpy(battle(12, railheadMap).g)).toBe(false);
  const { g } = battle(12),
    spies = (team: string) => g.players.filter((p) => p.team === team && p.pendingLoadout === "spy" && p.id !== 0);
  for (const p of g.players) if (p.id !== 0) p.hp = 0;
  postSpies(g);
  expect(spies("red")).toHaveLength(0);
  g.localPlayer.pendingLoadout = "spy";
  g.tick = botSpyRules.firstTicks + 15;
  postSpies(g);
  expect(spies("red")).toHaveLength(1);
  expect(spies("blue")).toHaveLength(0);
  postSpies(g);
  expect(spies("red")).toHaveLength(1);
  // Fallen, he comes back as he was, and the next is a while off.
  const [spy] = spies("red");
  equipLoadout(spy, "spy");
  postSpies(g);
  expect(spies("red")).toHaveLength(0);
});

it("takes a coat, is announced and heard, and is behind a player a while before the knife", () => {
  const { g, events } = battle(12),
    me = g.localPlayer,
    foes = g.players.filter((q) => q.team !== me.team),
    [spy] = foes,
    [, mate] = g.players.filter((q) => q.team === me.team);
  g.commandOverride = (_, q) => (q === spy ? botCommand(g, spy) : idle());
  g.tick = 300;
  g.players.forEach((q, i) => put(g, q, 60 + i * 2, q.team === "blue" ? 60 : -60));
  spy.pendingLoadout = "spy";
  g.respawn(spy);
  const at = { x: g.map.sectors[0].x, z: g.map.sectors[0].z };
  put(g, spy, at.x, at.z);
  put(g, mate, at.x + 4, at.z);
  for (let i = 0; i < 2 && mate.hp > 0; i++) g.damage(mate, 1000, spy.id, spy.team, { kind: "bullet", weapon: "x" } as never);
  for (let i = 0; i < 30 * 12 && !spy.coat; i++) g.step(idle());
  expect(spy.coat).toBeDefined();
  expect(spy.faction).toBe(factionFor(g.map, me.team));
  const news = events.find((e) => e.type === "spy" && e.phase === "coat")!;
  expect(spyNews(g, news)).toContain("NO BLUE");
  expect(betrays(g, spy)).toBe(true);
  expect(betrays({ humanPlayerIds: [spy.id] }, spy)).toBe(false);

  // Nothing else to do for him but the player's back, eight metres off.
  g.artillery.enabled = false;
  g.emplacements.clear();
  const open = [-4, -12, 4, 12, -20, 20].flatMap((x) => [-20, -10, 0, 10, 20].map((z) => ({ x, z })));
  const stand = open.find(({ x, z }) => walkSegment({ x, z }, { x, z: z + 9 }, g.map))!;
  put(g, spy, stand.x, stand.z + 8);
  put(g, me, stand.x, stand.z, 0);
  let near = 0;
  for (let i = 0; i < 30 * 30 && me.hp > 0 && !me.downed; i++) {
    g.step({ ...idle(), yaw: 0 });
    if (Math.hypot(spy.x - me.x, spy.z - me.z) < botSpyRules.player.near) near++;
  }
  expect(me.hp <= 0 || !!me.downed).toBe(true);
  expect(near).toBeGreaterThan(botSpyRules.player.ticks);
});
