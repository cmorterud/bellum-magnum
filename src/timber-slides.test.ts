import { expect, test } from "vitest";
import { botCommand } from "./bot-brain";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import { ctfMap } from "./ctf";
import { groundHeight } from "./map";
import { prepareNavigation } from "./navigation";
import { sawmillMap } from "./sawmill-map";
import { Game } from "./simulation";
import { slidePose, slideRules, slideSeconds, slideTowards } from "./timber-slides";

const map = ctfMap(sawmillMap);
const slides = map.slides!;

function valley(bots = false) {
  const g = new Game(new WorldCollision(map), true, 480 * 30, 3, undefined, {
    map,
    teamSize: 8,
    ambientArtillery: false,
    humanPlayerIds: bots ? [] : [0],
  });
  if (!bots) g.commandOverride = () => idle();
  g.step(idle());
  const p = g.players[0];
  for (const q of g.players) if (q !== p) Object.assign(q, { x: q.team === "blue" ? -158 : 158, z: q.teamIndex * 1.5 - 6 });
  return { g, p };
}
/** On the head of a slide, facing down the track. */
function atHead(g: Game, id = 0) {
  const p = g.players[0],
    { x, y, z, along } = slidePose(slides[id], 0);
  Object.assign(p, { x, y, z, yaw: Math.atan2(along.x, -along.z) });
  return { ...idle(), yaw: p.yaw, x: along.x, z: along.z };
}

test("a slide runs downhill all the way, faster than a sprint, and lets a man off slowly", () => {
  for (const slide of slides) {
    const seconds = slideSeconds(slide);
    expect(seconds).toBeGreaterThan(10);
    expect(seconds).toBeLessThan(20);
    let last = slidePose(slide, 0);
    for (let t = 0.1; t <= seconds; t += 0.1) {
      const now = slidePose(slide, t);
      expect(now.y).toBeLessThanOrEqual(last.y + 1e-6);
      expect(now.speed).toBeLessThanOrEqual(slideRules.top + 1e-6);
      // Never dug into the ground it passes over.
      expect(now.y).toBeGreaterThan(groundHeight(now.x, now.z, map) - 0.05);
      last = now;
    }
    const foot = slide.points[slide.points.length - 1],
      end = slidePose(slide, seconds);
    expect(end.done).toBe(true);
    expect(Math.hypot(end.x - foot.x, end.z - foot.z)).toBeLessThan(0.1);
    expect(end.speed).toBeCloseTo(slideRules.foot, 1);
  }
});

test("the two slides are each other's twin", () => {
  slides[0].points.forEach((a, i) => {
    const b = slides[1].points[i];
    expect([b.x, b.y, b.z].map((v) => +v.toFixed(6))).toEqual([-a.x, a.y, -a.z].map((v) => +(v + 0).toFixed(6)));
  });
});

test("a player walks onto the head and rides to the foot", () => {
  const { g, p } = valley();
  g.step(atHead(g));
  expect(p.slide).toBeDefined();
  let ticks = 0;
  while (p.slide && ticks++ < 900) g.step({ ...idle(), yaw: p.yaw });
  expect(ticks / 30).toBeCloseTo(slideSeconds(slides[0]), 0);
  const foot = slides[0].points[slides[0].points.length - 1];
  expect(Math.hypot(p.x - foot.x, p.z - foot.z)).toBeLessThan(1.5);
  expect(p.hp).toBe(100);
});

test("standing at the head, or walking away from it, takes no sledge", () => {
  const { g, p } = valley();
  const down = atHead(g);
  g.step({ ...idle(), yaw: p.yaw });
  expect(p.slide).toBeUndefined();
  g.step({ ...down, x: -down.x, z: -down.z });
  expect(p.slide).toBeUndefined();
});

test("he may jump off on the way, and a man hit comes down off the track", () => {
  for (const how of ["jump", "shot"]) {
    const { g, p } = valley();
    g.step(atHead(g));
    for (let i = 0; i < 90; i++) g.step({ ...idle(), yaw: p.yaw });
    expect(p.slide).toBeDefined();
    if (how === "jump") g.step({ ...idle(), yaw: p.yaw, mantle: true });
    else {
      p.hp = 0;
      g.step(idle());
    }
    expect(p.slide).toBeUndefined();
    for (let i = 0; i < 60; i++) g.step({ ...idle(), yaw: p.yaw });
    if (how === "jump") expect(Math.abs(p.y - groundHeight(p.x, p.z, map))).toBeLessThan(1.5);
  }
});

test("a slide is the way home only for the side it runs toward", () => {
  const { red, blue } = map.ctfLayout!.drops;
  expect(slideTowards(map, red, blue)).toBe(0);
  expect(slideTowards(map, blue, red)).toBe(1);
  expect(slideTowards(map, { x: 0, z: 0 }, blue)).toBeUndefined();
});

test("a bot with the flag goes up the back way and rides home", () => {
  const { g, p } = valley(true);
  prepareNavigation(g.map);
  const flag = g.ctf!.flags.find((f) => f.team !== p.team)!;
  const stand = map.ctfLayout!.drops[flag.team];
  Object.assign(p, { x: stand.x, z: stand.z, y: groundHeight(stand.x, stand.z, map) });
  let rode = false;
  for (let i = 0; i < 60 * 30 && !rode; i++) {
    // Nobody to stop him, and no car to fetch him.
    for (const q of g.players) if (q.team !== p.team) q.hp = 0;
    for (const b of g.sidecars.list) b.state = "wreck";
    g.step(botCommand(g, p));
    rode = !!p.slide && flag.carrier === p.id;
  }
  expect(rode).toBe(true);
});
