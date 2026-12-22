import { expect, it } from "vitest";
import { WorldCollision } from "./collision-world";
import { industrialMap } from "./map";
import { Game } from "./simulation";
import { Spectator, spectateRules, watchOrder } from "./spectate";

const scene = (humans = [0]) =>
  new Game(new WorldCollision(industrialMap), true, 60000, 1, undefined, {
    wounds: false,
    map: industrialMap,
    teamSize: 6,
    humanPlayerIds: humans,
    ambientArtillery: false,
  });
// You fall at x 0; comrades stand 10 m apart, the farther the higher their number.
const fallen = (wait: number, humans?: number[]) => {
  const g = scene(humans),
    p = g.players[0];
  g.tick = 1000;
  for (const q of g.players) Object.assign(q, { x: q.id * 10, z: 0, protectedUntil: 0 });
  (g as unknown as { damage: (...a: unknown[]) => void }).damage(p, 200, 6, "red", {
    kind: "bullet",
    weapon: "x",
    from: { x: 5, y: 1, z: 0 },
  });
  p.respawnAt = g.tick + wait;
  return { g, p, s: new Spectator() };
};

it("lets the death play out, then watches the nearest comrade until you deploy", () => {
  const { g, p, s } = fallen(360);
  g.tick += spectateRules.after - 1;
  expect(s.update(g)).toBeNull();
  g.tick++;
  expect(s.update(g)).toBe(1);
  // He stays on screen though another is nearer now.
  g.players[1].x = 500;
  expect(s.update(g)).toBe(1);
  g.players[1].hp = 0;
  expect(s.update(g)).toBe(2);
  g.tick = p.respawnAt;
  g.respawn(p);
  expect(s.update(g)).toBeNull();
});

it("leaves a three second death alone, and a click leaves a long one early", () => {
  const short = fallen(90);
  for (let i = 0; i < 90; i++, short.g.tick++) expect(short.s.update(short.g)).toBeNull();
  const { g, s } = fallen(360);
  g.tick += spectateRules.early - 1;
  expect(s.ready(g)).toBe(false);
  expect(s.update(g, 1)).toBeNull();
  g.tick++;
  expect(s.ready(g)).toBe(true);
  expect(s.update(g, 1)).toBe(1);
});

it("steps on through everyone once, back the way it came, and never to an enemy", () => {
  const { g, s } = fallen(3600);
  g.tick += spectateRules.after;
  const seen = [s.update(g)];
  for (let i = 0; i < 4; i++) {
    // They move about; nobody comes round twice for it.
    for (const q of g.players.slice(1)) q.x = Math.abs(Math.sin(q.id * 7 + i)) * 100;
    seen.push(s.update(g, 1));
  }
  expect([...seen].sort()).toEqual([1, 2, 3, 4, 5]);
  expect(s.update(g, -1)).toBe(seen[3]);
  expect(s.update(g, -1)).toBe(seen[2]);
  expect(s.update(g, 1)).toBe(seen[3]);
  expect(s.update(g, 1)).toBe(seen[4]);
  // All seen: round again, with somebody else.
  const again = s.update(g, 1)!;
  expect(again).not.toBe(seen[4]);
  expect(g.players[again].team).toBe("blue");
});

it("looks at the squadmate you deploy on first, then the squad, then other players, then bots", () => {
  const { g, p } = fallen(3600, [0, 2, 4]);
  p.deployAt = "mate:4";
  expect(watchOrder(g, p).map((q) => q.id)).toEqual([4, 2, 1, 3, 5]);
  // A tank's crew and the wounded wait till there is nobody else.
  g.players[4].tank = 0;
  expect(watchOrder(g, p).map((q) => q.id)).toEqual([2, 1, 3, 5]);
  for (const q of g.players) if (q.id !== 4 && q.id !== 0) q.hp = 0;
  expect(watchOrder(g, p).map((q) => q.id)).toEqual([4]);
});

it("holds on a comrade when he is the last, tank or not, and stops with nobody left", () => {
  const { g, s } = fallen(3600);
  g.tick += spectateRules.after;
  for (const q of g.players) if (q.team === "blue" && q.id > 1) q.hp = 0;
  g.players[1].tank = 0;
  for (let i = 0; i < 3; i++) expect(s.update(g)).toBe(1);
  expect(s.update(g, 1)).toBe(1);
  g.players[1].hp = 0;
  expect(s.update(g)).toBeNull();
});
