import { expect, it } from "vitest";
import { battleModes } from "./battle-modes";
import { battlefields } from "./battlefields";
import { elbowRoom, elbowRules } from "./bot-elbow-room";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import { dominationRules } from "./domination";
import { dist, groundHeight } from "./map";
import { Game } from "./simulation";

const map = battleModes(battlefields.find((m) => m.id === "verdun")!)[0].map;

/** Four men dropped on one spot of a flag, and the rest of the army far away. */
function knot() {
  const g = new Game(new WorldCollision(map), true, 1800, 1, { difficulty: "regular" }, { map, teamSize: 8, humanPlayerIds: [] });
  const flag = g.sectors[0],
    men = g.players.filter((p) => p.team === "blue").slice(0, 4);
  for (const p of g.players) p.hp = men.includes(p) ? 100 : 0;
  men.forEach((p, i) => {
    p.x = flag.x + i * 0.4;
    p.z = flag.z;
    p.y = groundHeight(p.x, p.z, g.map);
    p.vx = p.vz = 0;
  });
  return { g, flag, men };
}
/** Everyone's orders carried out for `ticks`, at 3 m a second. */
function run(g: Game, men: Game["players"], ticks: number, order = idle) {
  for (let i = 0; i < ticks; i++) {
    g.tick++;
    for (const p of men) {
      const c = elbowRoom(g, p, order());
      p.x += c.x * 0.1;
      p.z += c.z * 0.1;
      p.y = groundHeight(p.x, p.z, g.map);
    }
  }
}
const nearest = (men: Game["players"]) => Math.min(...men.flatMap((p) => men.filter((q) => q !== p).map((q) => dist(p, q))));

it("spreads men who stand together, and keeps them on their flag", () => {
  const { g, flag, men } = knot();
  run(g, men, 300);
  expect(nearest(men)).toBeGreaterThan(elbowRules.close - 0.3);
  for (const p of men) expect(dist(p, flag)).toBeLessThan(dominationRules.radius);
});

it("leaves a man alone who is firing, or has room already", () => {
  const { g, men } = knot();
  run(g, men, 60, () => ({ ...idle(), fire: true }));
  expect(nearest(men)).toBeLessThan(0.5);
  run(g, men, 300);
  const before = men.map((p) => p.x);
  run(g, men, 120);
  expect(men.map((p) => p.x)).toEqual(before);
});

it("holds a trench from the new place", () => {
  const { g, men } = knot();
  for (const p of men) p.forwardPost = { x: p.x, z: p.z };
  run(g, men, 300);
  for (const p of men) expect(dist(p, p.forwardPost!)).toBeLessThan(0.1);
});
