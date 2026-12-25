import { expect, it } from "vitest";
import { FriendMarks } from "./friend-marks";
import { Game } from "./simulation";

const field = () => {
  const g = new Game({ ray: () => 1 } as never, true, 9000, 7, { difficulty: "regular" }, { teamSize: 4 });
  const p = g.localPlayer;
  for (const q of g.players) if (q !== p) Object.assign(q, { x: 500, z: 500 });
  Object.assign(p, { x: 0, y: 0, z: 0 });
  const mates = g.players.filter((q) => q !== p && q.team === p.team),
    enemy = g.players.find((q) => q.team !== p.team)!;
  return { g, p, mates, enemy, eye: { x: 0, y: 1.6, z: 0 } };
};
const put = (q: object, x: number, z: number) => Object.assign(q, { x, y: 0, z, hp: 100 });

it("marks friends near the crosshair, never an enemy", () => {
  const { g, p, mates, enemy, eye } = field();
  put(mates[0], 0, -30);
  put(mates[1], 30, -5);
  put(mates[2], 0, -80);
  put(enemy, 1, -25);
  const ahead = new FriendMarks().ahead(g, p, eye, 0, -0.03);
  expect(ahead.marked).toEqual([mates[0]]);
  expect(ahead.aimed).toBe(true);
  expect(new FriendMarks().ahead(g, p, eye, 0.1, -0.03)).toMatchObject({ aimed: false, marked: [mates[0]] });
});

it("knows a friend who has a name already, without marking him twice", () => {
  const { g, p, mates, eye } = field();
  put(mates[0], 0, -30);
  expect(new FriendMarks().ahead(g, p, eye, 0, -0.03, 1, () => true)).toEqual({ marked: [], aimed: true });
});

it("reaches further through a scope, and never through a wall or smoke", () => {
  const { g, p, mates, eye } = field();
  put(mates[0], 0, -100);
  expect(new FriendMarks().ahead(g, p, eye, 0, 0).marked).toEqual([]);
  expect(new FriendMarks().ahead(g, p, eye, 0, 0, 0.3).marked).toEqual([mates[0]]);
  put(mates[0], 0, -30);
  g.tick = 300;
  g.smokeClouds.push({ id: 1, x: 0, y: 0, z: -15, bornAt: 0, expiresAt: 900, actor: p.id, team: p.team } as never);
  expect(new FriendMarks().ahead(g, p, eye, 0, 0).marked).toEqual([]);
  g.smokeClouds.length = 0;
  (g as { collision: unknown }).collision = { ray: () => 0.4 };
  expect(new FriendMarks().ahead(g, p, eye, 0, 0)).toEqual({ marked: [], aimed: false });
});
