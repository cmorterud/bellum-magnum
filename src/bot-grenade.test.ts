import { describe, expect, it } from "vitest";
import { bombRules, evadeGrenade } from "./bot-grenade";
import { type MapDefinition, dist, testYard } from "./map";
import type { Difficulty, Grenade } from "./sim-types";
import { Game } from "./simulation";

const open = (difficulty: Difficulty = "regular", ray: () => number = () => 1) => {
  const map: MapDefinition = { ...testYard, boxes: [] };
  const g = new Game(
    { ray, move: (p) => ({ x: p.x, z: p.z }) },
    true,
    1800,
    12345,
    { difficulty },
    {
      map,
      teamSize: 12,
      assaults: false,
      humanPlayerIds: [],
      ambientArtillery: false,
    },
  );
  return g;
};
const bomb = (g: Game, over: Partial<Grenade> = {}): Grenade => {
  const p = g.players[1];
  const b = {
    id: 900,
    actor: g.players.find((q) => q.team !== p.team)!.id,
    team: p.team === "blue" ? "red" : "blue",
    x: p.x + 1,
    y: p.y + 0.1,
    z: p.z,
    vx: 0,
    vy: 0,
    vz: 0,
    explodeAt: g.tick + 90,
    ...over,
  } as Grenade;
  g.grenades.push(b);
  return b;
};
/** The first tick each man of the side, stood where the grenade lies, sets off; Infinity for one who never notices. */
const starts = (difficulty: Difficulty) => {
  const g = open(difficulty),
    side = g.players.filter((q) => q.team === g.players[1].team),
    at = { x: g.players[1].x, z: g.players[1].z };
  bomb(g);
  for (const q of side) Object.assign(q, at);
  const first = side.map(() => Infinity);
  for (let t = 0; t < 60; t++, g.tick++) side.forEach((q, i) => evadeGrenade(g, q) && (first[i] = Math.min(first[i], t)));
  return first;
};

describe("a live grenade beside a bot", () => {
  it("makes him run to somewhere farther from it, after a moment", () => {
    const g = open();
    for (const p of g.players.filter((q) => q.team === g.players[1].team)) {
      g.grenades.length = 0;
      const b = bomb(g, { id: 900 + p.id, x: p.x + 1, z: p.z });
      expect(evadeGrenade(g, p)).toBeNull();
      const from = g.tick;
      let c = null;
      while (!c && g.tick < from + 60) {
        g.tick++;
        c = evadeGrenade(g, p);
      }
      g.tick = from;
      if (!c) continue;
      expect(p.mode).toBe("Clear of a grenade");
      expect(c.sprint).toBe(true);
      expect(dist({ x: p.x + c.x, z: p.z + c.z }, b)).toBeGreaterThan(dist(p, b));
      return;
    }
    expect.unreachable("nobody ran");
  });

  it("is noticed sooner, and by more men, at the harder levels", () => {
    const noticed = (d: Difficulty) => starts(d).filter(Number.isFinite);
    for (const d of ["recruit", "regular", "veteran"] as const) {
      expect(noticed(d).length).toBeGreaterThan(0);
      expect(Math.min(...noticed(d))).toBeGreaterThanOrEqual(bombRules.notice[d]);
    }
    expect(noticed("veteran").length).toBeGreaterThanOrEqual(noticed("recruit").length);
  });

  it("is left alone when it is smoke, his own side's, or out of reach", () => {
    const g = open(),
      p = g.players[1];
    const still = (over: Partial<Grenade>) => {
      g.grenades.length = 0;
      bomb(g, over);
      const from = g.tick;
      let ran = false;
      for (; g.tick < from + 60; g.tick++) ran ||= !!evadeGrenade(g, p);
      g.tick = from;
      return !ran;
    };
    expect(still({ kind: "smoke" })).toBe(true);
    expect(still({ team: p.team, actor: g.players[2].id })).toBe(true);
    expect(still({ x: p.x + bombRules.near + 1 })).toBe(true);
  });
});
