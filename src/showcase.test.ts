import { describe, expect, it } from "vitest";
import { battlefields } from "./battlefields";
import { groundHeight, playArea, type MapDefinition } from "./map";
import { Game } from "./simulation";
import { botCommand } from "./bot-brain";
import { WorldCollision } from "./collision-world";
import { prepareNavigation } from "./navigation";
import type { Event } from "./sim-types";
import { ShowcaseDirector, type ShowcaseScene } from "./showcase-director";
import { LandingShowcase } from "./showcase";

// The landing page's live battle on the real battlefields: real bots, real
// ground and real walls (WorldCollision stands in for the renderer's physics).
// The camera must stay above the ground, out of the walls and over the field,
// and find the fighting.
function filmBattle(map: MapDefinition, seconds: number) {
  const collision = new WorldCollision(map);
  const g = new Game(collision, true, 600 * 30, 4001, { difficulty: "regular" }, { map, teamSize: 10, humanPlayerIds: [] });
  prepareNavigation(g.map);
  const area = playArea(map),
    blasts: ShowcaseScene["blasts"][number][] = [];
  const scene: ShowcaseScene = {
    soldiers: g.players,
    blasts,
    ground: (x, z) => (map.sky ? Number.NaN : groundHeight(x, z, g.map)),
    ray: (a, b) => collision.ray(a, b),
    spawn: map.spawn,
    extent: { x: area.width / 2, z: area.depth / 2 },
    enclosed: !!map.fort,
  };
  const director = new ShowcaseDirector(!!map.fort, 11);
  const frames: { camera: ReturnType<ShowcaseDirector["frame"]>; tick: number }[] = [];
  for (let tick = 0; tick < seconds * 30 && g.phase === "playing"; tick++) {
    g.step({ ...botCommand(g, g.players[0]), firstPerson: false });
    for (const e of g.events as Event[])
      if (e.type === "artilleryImpact" || e.type === "grenadeExplosion") blasts.push({ ...e.at, at: g.tick / 30 });
    // Film at 15 frames a second: plenty to see where the camera goes.
    if (tick % 2 === 0) frames.push({ camera: director.frame(scene, g.tick / 30, 2 / 30), tick: g.tick });
  }
  return { g, frames, collision };
}

const outdoor = battlefields.filter((m) => ["verdun", "trenches", "gallipoli", "spring-offensive"].includes(m.id));

describe.each(outdoor.map((m) => [m.id, m] as const))("the live battle on %s", (_id, map) => {
  it("keeps the camera above the ground and over the battlefield, close to the fighting", { timeout: 60_000 }, () => {
    const { g, frames } = filmBattle(map, 45);
    const area = playArea(map);
    let near = 0;
    for (const { camera } of frames) {
      expect(camera.y).toBeGreaterThan(groundHeight(camera.x, camera.z, g.map) + 1.2);
      expect(Math.abs(camera.x)).toBeLessThanOrEqual(area.width / 2 + 40.01);
      expect(Math.abs(camera.z)).toBeLessThanOrEqual(area.depth / 2 + 40.01);
      // What it looks at has soldiers around it.
      if (g.players.some((p) => p.hp > 0 && Math.hypot(p.x - camera.tx, p.z - camera.tz) < 45)) near++;
    }
    expect(near / frames.length).toBeGreaterThan(0.6);
  });
});

it("films Fort Vaux from inside its rooms and passages, never through a wall or the roof", { timeout: 60_000 }, () => {
  const map = battlefields.find((m) => m.id === "fort-vaux")!;
  const { frames, collision, g } = filmBattle(map, 40);
  let clear = 0;
  for (const { camera, tick } of frames) {
    expect(camera.y).toBeLessThan(4.3);
    // The camera can see the soldier it rides with, or where he fell.
    const rider = g.players.find((p) => Math.hypot(p.x - camera.x, p.z - camera.z) < 6);
    if (rider && collision.ray({ x: rider.x, y: rider.y + 1.5, z: rider.z }, camera) > 0.95) clear++;
    expect(tick).toBeGreaterThan(0);
  }
  // Seeded battle: which riders live shifts with any change to how bots
  // fight (one-thrust bayonet kills moved it from 0.7+ to 0.64; the hive
  // brain with morale on Fort Vaux to 0.55).
  expect(clear / frames.length).toBeGreaterThan(0.5);
});

describe("the live battle behind the page", () => {
  const rig = () => {
    const map = battlefields.find((m) => m.id === "fort-vaux")!;
    const collision = new WorldCollision(map),
      calls = { kept: 0, draws: 0, resets: 0, slow: 0 };
    const renderer = {
      app: { autoRender: true },
      tickSpan: 1,
      filmCamera: null as unknown,
      reset() {
        calls.resets++;
      },
      ray: (a: never, b: never) => collision.ray(a, b),
      remember() {},
      effect() {},
      draw() {
        calls.draws++;
      },
      keepAsStandIns() {
        calls.kept++;
      },
    };
    const battlefield = { reset() {}, event() {}, step() {} };
    const showcase = new LandingShowcase({
      renderer: renderer as never,
      battlefield: battlefield as never,
      map,
      autoRender: true,
      create: (seed) => {
        const g = new Game(collision, true, 600 * 30, seed, undefined, { map, teamSize: 2, humanPlayerIds: [] });
        prepareNavigation(g.map);
        return g;
      },
      onSlow: () => {
        calls.slow++;
      },
    });
    return { showcase, renderer, calls };
  };

  it("plays smoothly on a computer that keeps up", () => {
    const { showcase, renderer, calls } = rig();
    for (let i = 0; i < 60 * 12; i++) showcase.frame(1 / 60);
    expect(calls.slow).toBe(0);
    expect(calls.draws).toBe(60 * 12);
    expect(showcase.game.tick).toBeGreaterThan(30 * 11);
    expect(renderer.filmCamera).not.toBeNull();
  });

  it("gives up for the still picture on a computer that can't keep up", () => {
    const { showcase, calls } = rig();
    for (let i = 0; i < 10 * 8 && !calls.slow; i++) showcase.frame(1 / 10);
    expect(calls.slow).toBe(1);
  });

  it("stops drawing while the hero is off screen, and hands its soldiers to the match", () => {
    const { showcase, renderer, calls } = rig();
    showcase.show(false);
    expect(renderer.app.autoRender).toBe(false);
    showcase.frame(1 / 60);
    expect(calls.draws).toBe(0);
    showcase.show(true);
    showcase.frame(1 / 60);
    expect(calls.draws).toBe(1);
    showcase.stop();
    expect(renderer.app.autoRender).toBe(true);
    expect(renderer.filmCamera).toBeNull();
    expect(calls.kept).toBe(1);
    showcase.frame(1 / 60);
    expect(calls.draws).toBe(1);
  });
});
