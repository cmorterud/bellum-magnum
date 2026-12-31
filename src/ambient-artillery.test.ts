import { expect, it } from "vitest";
import { Entity } from "playcanvas";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import type { Event } from "./sim-types";
import { idle } from "./command";
import { advanceArtillery, ambientArtilleryRules, artilleryRules } from "./artillery";
import { ambientArtilleryExplosionProfile, artilleryExplosionProfile } from "./destruction";
import { testYard, dist } from "./map";
import { trenchMap } from "./ypres-map";
import { Renderer } from "./rendering";
import { blastLooks } from "./battle-fx";
import { PlaytestLog } from "./playtest";

const flat = { ...testYard, boxes: [], scoring: "eliminations" as const };
const scene = (map = trenchMap, seed = 12345) => new Game(new WorldCollision(map), false, 5000, seed, undefined, { wounds: false, map });

it("lands reproducible single stray shells at irregular intervals, independently of combat and team charges", () => {
  function run(seed: number) {
    const g = scene(trenchMap, seed),
      events: Event[] = [];
    const charges = { ...g.artillery.readyAt },
      combatSeed = g.seed;
    for (let n = 0; n < 8; n++) {
      g.tick = g.artillery.ambient.nextAt;
      g.events = [];
      advanceArtillery(g);
      expect(g.artillery.shells).toHaveLength(1);
      expect(g.artillery.missions).toHaveLength(0);
      events.push(...g.events);
      for (let i = 0; i < artilleryRules.flightTicks + 5; i++) {
        g.tick++;
        g.events = [];
        advanceArtillery(g);
        events.push(...g.events);
      }
      expect(g.artillery.shells).toHaveLength(0);
    }
    expect(g.seed).toBe(combatSeed);
    expect(g.artillery.readyAt).toEqual(charges);
    const launches = events.filter((e) => e.type === "artilleryLaunch");
    const impacts = events.filter((e) => e.type === "artilleryImpact");
    expect(launches).toHaveLength(8);
    expect(impacts).toHaveLength(8);
    expect(events.some((e) => e.type === "artilleryCall")).toBe(false);
    const gaps = launches.slice(1).map((e, i) => e.tick - launches[i].tick);
    expect(new Set(gaps).size).toBeGreaterThan(3);
    for (const gap of gaps) {
      expect(gap).toBeGreaterThanOrEqual(ambientArtilleryRules.minInterval);
      expect(gap).toBeLessThanOrEqual(ambientArtilleryRules.maxInterval);
    }
    for (const e of impacts) {
      expect(e.ambient).toBe(true);
      expect(e.actor).toBe(-1);
      expect(e.radius).toBe(18);
      expect(Math.abs(e.at.x)).toBeLessThan(g.map.width / 2 - 7.9);
      expect(Math.abs(e.at.z)).toBeLessThan(g.map.depth / 2 - 7.9);
      for (const spawn of Object.values(g.map.spawn)) expect(dist(e.at, spawn)).toBeGreaterThan(33.9);
    }
    // Holes, but of an ordinary shell's size.
    const shapes = g.map.destruction!.craters.flatMap((c) => c.shape ?? []);
    expect(shapes.length).toBeGreaterThan(0);
    for (const shape of shapes) expect(Math.max(shape.radiusX, shape.radiusZ)).toBeLessThan(3);
    const log = new PlaytestLog();
    log.events.push(...events);
    expect(log.summary().ambientArtilleryImpacts).toBe(8);
    return impacts.map((e) => [e.tick, e.at.x, e.at.z]);
  }
  const first = run(12345);
  expect(run(12345)).toEqual(first);
  expect(run(9876)).not.toEqual(first);
});

it("damages both teams beyond the guided shell radius without awarding kills or team points; spawn protection remains", () => {
  const g = scene(flat),
    p = g.players[0];
  // Beyond the guided shell's 9 m reach, well inside the stray shell's 18 m.
  Object.assign(p, { x: -11.25, z: 0, y: 0, protectedUntil: 0 });
  g.players.push({ ...p, id: 1, team: "red", x: 11.25 });
  g.players.push({ ...p, id: 2, x: 2, protectedUntil: 100 });
  g.tick = 1;
  g.artillery.shells.push({
    id: 1,
    mission: 1,
    actor: -1,
    team: "blue",
    ambient: true,
    x: 0,
    z: 0,
    y: 0.03,
    vx: 0,
    vy: -20,
    vz: 0,
    bornAt: 0,
  });
  advanceArtillery(g);
  expect(g.players[0].hp).toBeLessThan(20);
  expect(g.players[1].hp).toBe(g.players[0].hp);
  expect(g.players[2].hp).toBe(100);
  for (const player of g.players.slice(0, 2)) player.hp = 1;
  g.explode({ x: 0, y: 0.05, z: 0 }, -1, null, ambientArtilleryExplosionProfile);
  expect(g.players.slice(0, 2).every((p) => p.hp === 0 && p.deaths === 1 && p.kills === 0)).toBe(true);
  expect(g.scores).toEqual({ blue: 0, red: 0 });
  expect(ambientArtilleryExplosionProfile.radius).toBe(artilleryExplosionProfile.radius * 2);
  // It digs no more than any other shell.
  for (const key of ["craterRadius", "craterDepth", "terrainReach", "bankDepth"] as const)
    expect(ambientArtilleryExplosionProfile[key]).toBe(artilleryExplosionProfile[key]);
  expect(ambientArtilleryExplosionProfile.damage).toBe(artilleryExplosionProfile.damage);
});

it("keeps intact trench earth protective against a heavy shell", () => {
  const g = scene(),
    p = g.players[0];
  Object.assign(p, { x: -21, z: -33, y: 0, protectedUntil: 0 });
  const hits = g.explode({ x: -15, y: 2.45, z: -33 }, -1, null, ambientArtilleryExplosionProfile);
  expect(hits).toEqual([]);
  expect(p.hp).toBe(100);
});

it("only enables ambient artillery on trench maps, snapshots the schedule and resets it with the match", () => {
  const g = scene(),
    original = g.artillery.ambient.nextAt;
  expect(scene(flat).artillery.ambient.enabled).toBe(false);
  expect(g.artillery.ambient.enabled).toBe(true);
  const snapshot = g.snapshot();
  snapshot.artillery.ambient.nextAt = -1;
  expect(g.artillery.ambient.nextAt).toBe(original);
  g.tick = original - 1;
  advanceArtillery(g);
  expect(g.artillery.shells).toHaveLength(0);
  g.artillery.enabled = false;
  g.tick = original;
  advanceArtillery(g);
  expect(g.artillery.shells).toHaveLength(0);
  g.artillery.enabled = true;
  g.artillery.ambient.enabled = false;
  advanceArtillery(g);
  expect(g.artillery.shells).toHaveLength(0);
  g.artillery.ambient.enabled = true;
  g.phase = "ended";
  g.step(idle());
  expect(g.artillery.shells).toHaveLength(0);
  expect(scene().artillery.ambient.nextAt).toBe(original);
  const off = new Game(new WorldCollision(trenchMap), false, 1000, 1, undefined, {
    wounds: false,
    map: trenchMap,
    ambientArtillery: false,
  });
  expect(off.artillery.ambient.enabled).toBe(false);
});

it("draws stray heavy shells with the heavy burst look and regular fire with the field-gun look", () => {
  function render(ambient: boolean) {
    const kinds: string[] = [];
    let dust = 0;
    const r = Object.assign(Object.create(Renderer.prototype), {
      camera: new Entity("camera"),
      casualties: [],
      blastSequence: 0,
      people: new Map(),
      map: trenchMap,
      battle: () => ({
        core: {
          blast: (_at: unknown, kind: string) => kinds.push(kind),
          mark: () => {},
          earthRain: () => {},
          shellDust: () => dust++,
          options: { earth: [0, 0, 0] },
        },
      }),
    });
    r.effect({
      type: "artilleryImpact",
      id: 1,
      tick: 1,
      actor: -1,
      mission: 1,
      shell: 1,
      at: { x: 0, y: 0, z: 0 },
      radius: ambient ? 24 : 6,
      hits: [],
      ambient,
    });
    // Every shell throws up its dirt, a stray one too.
    expect(dust).toBe(1);
    return kinds;
  }
  expect(render(false)).toEqual(["field"]);
  expect(render(true)).toEqual(["heavy"]);
  expect(blastLooks.heavy.column).toBeGreaterThan(blastLooks.field.column * 1.4);
});
