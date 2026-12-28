import { describe, expect, test } from "vitest";
import { trenchMap } from "./trench-map";
import { groundHeight } from "./map";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import { footSurface } from "./foot-surface";
import { duckboards } from "./duckboards";
import { lookFor } from "./map-look";
import {
  floodAt,
  floodStrips,
  measureFreshPond,
  measurePond,
  onDuckboard,
  pondHolds,
  pondLevel,
  puddleMaskFloor,
  puddleMaskPixels,
  puddleThreshold,
  rainDrops,
  rainPace,
  rainPonds,
  supportsRain,
  trenchFloorWeight,
  trenchWaterLevel,
  waterDepth,
  weatherRules,
  type RainDrop,
} from "./weather";
import { artilleryExplosionProfile } from "./destruction";
import { craterPonds } from "./no-mans-land";

describe("rain on Ypres", () => {
  test("only Ypres has weather, and only when the match asks for it", () => {
    expect(supportsRain(trenchMap)).toBe(true);
    expect(supportsRain({ id: "night-raid" })).toBe(false);
    expect(supportsRain({ id: "verdun" })).toBe(false);
    expect(new Game(new WorldCollision(trenchMap), false, 300, 1, undefined, { map: trenchMap, rain: true }).rain).toBe(true);
    expect(new Game(new WorldCollision(trenchMap), false, 300, 1, undefined, { map: trenchMap }).rain).toBe(false);
  });

  test("the water rises through the match and then holds", () => {
    expect(floodAt(0)).toBeCloseTo(weatherRules.startFlood);
    let previous = floodAt(0);
    for (let s = 30; s <= weatherRules.riseSeconds; s += 30) {
      expect(floodAt(s * 30)).toBeGreaterThan(previous);
      previous = floodAt(s * 30);
    }
    expect(floodAt(weatherRules.riseSeconds * 30)).toBeCloseTo(1);
    expect(floodAt(weatherRules.riseSeconds * 60)).toBeCloseTo(1);
  });

  test("shell holes fill above their old water and stay inside their bowls", () => {
    const ponds = rainPonds(trenchMap);
    // The old craters and the shell scars between the lines.
    // (A crater also drawn as a scar fills once.)
    const dry = craterPonds(trenchMap).filter((p, i, all) => !all.slice(0, i).some((q) => Math.hypot(p.x - q.x, p.z - q.z) < 1.5));
    expect(ponds.length).toBeGreaterThanOrEqual(dry.length);
    for (const p of ponds) {
      expect(p.high).toBeGreaterThan(p.low);
      // Ground under every edge vertex is at or above the high water: no water hangs in the air.
      p.edge.forEach((r, i) => {
        const a = (i / p.edge.length) * Math.PI * 2;
        expect(groundHeight(p.x + Math.cos(a) * r, p.z + Math.sin(a) * r, trenchMap)).toBeGreaterThan(p.high - 0.03);
      });
    }
    const deep = ponds[0];
    expect(waterDepth(deep, trenchMap, 1)).toBeGreaterThan(waterDepth(deep, trenchMap, 0.2));
    expect(pondLevel(deep, 1)).toBeCloseTo(deep.high);
  });

  test("the trench floor floods but the duckboards stay above the water", () => {
    expect(floodStrips(trenchMap).length).toBeGreaterThan(10);
    expect(trenchWaterLevel(1)).toBeLessThan(0.0475);
    // At full flood the whole floor passes the alpha test: the mask never
    // falls below its floor, and the test stays under it.
    const mask = puddleMaskPixels(32).filter((_, i) => i % 4 === 3);
    expect(Math.min(...mask) / 255).toBeGreaterThanOrEqual(puddleMaskFloor - 0.01);
    expect(puddleThreshold(1)).toBeLessThan(puddleMaskFloor);
    expect(puddleThreshold(0.2)).toBeGreaterThan(puddleThreshold(0.6));
    // Yet a vertex weight under half still cuts the water (floor mask × weight).
    expect(puddleMaskFloor * 0.45).toBeLessThan(puddleThreshold(1));
  });

  // Cody, 2026-12-13: "The puddles are floating." Shells blew holes under
  // the trench floor's flat sheet and through the old ponds' banks, and the
  // water stayed where it was, hanging over the new ground.
  describe("the water follows ground reshaped by shellfire", () => {
    const shelled = () => {
      const map = { ...trenchMap };
      void map.terrain;
      const g = new Game(new WorldCollision(map), false, 1200, 12345, undefined, { map, ambientArtillery: false });
      const blast = (x: number, z: number) => g.explode({ x, y: groundHeight(x, z, g.map) + 0.15, z }, -1, null, artilleryExplosionProfile);
      return { g, blast };
    };

    test("the trench floor's water shows on the floor and thins out over a hole blown into it", () => {
      expect(trenchFloorWeight(0)).toBe(1);
      expect(trenchFloorWeight(0.5)).toBe(1);
      expect(trenchFloorWeight(-0.3)).toBe(0);
      const { g, blast } = shelled();
      const strip = floodStrips(g.map).find((s) => s.x1 - s.x0 > 4)!,
        z = (strip.z0 + strip.z1) / 2,
        x = (strip.x0 + strip.x1) / 2;
      blast(x, z);
      blast(x + 1, z + 2);
      const level = trenchWaterLevel(1);
      let hole = 0;
      for (let px = strip.x0; px <= strip.x1; px += 0.25)
        for (let pz = z - 6; pz <= z + 6; pz += 0.25) {
          const ground = groundHeight(px, pz, g.map);
          if (level - ground > 0.3) hole++;
          // Where the sheet still shows, it lies on the ground, never over a drop.
          if (trenchFloorWeight(ground) >= 0.45) expect(level - ground).toBeLessThan(0.18);
        }
      expect(hole).toBeGreaterThan(20);
    });

    test("an old pond whose bank is blown open no longer holds, and measured again it does", () => {
      const { g, blast } = shelled();
      const pond = rainPonds(g.map).reduce((a, b) => (b.reach > a.reach ? b : a));
      expect(pondHolds(pond, g.map)).toBe(true);
      // A shell on the bank: the old outline now hangs over lower ground.
      const a = 0,
        r = pond.edge[0];
      blast(pond.x + Math.cos(a) * r, pond.z + Math.sin(a) * r);
      expect(pondHolds(pond, g.map)).toBe(false);
      const again = measurePond(pond.bowl!, g.map);
      if (again) expect(pondHolds(again, g.map)).toBe(true);
    });

    test("a fresh crater's pond is held by its ground", () => {
      const { g, blast } = shelled();
      for (const [x, z] of [
        [0, 20],
        [0.8, 21.5],
        [-1, 19],
        [10, -30],
      ])
        blast(x, z);
      let measured = 0;
      for (const c of g.map.destruction!.craters) {
        const pond = measureFreshPond(c, g.map);
        if (!pond) continue;
        measured++;
        expect(pondHolds(pond, g.map)).toBe(true);
      }
      expect(measured).toBeGreaterThan(0);
    });
  });

  test("mud slows a stride, water more, and the duckboards not at all", () => {
    const board = duckboards(trenchMap)[0];
    expect(onDuckboard(board, trenchMap)).toBe(true);
    expect(rainPace(board, trenchMap, 1)).toBe(1);
    const field = { x: -30, z: 63 };
    expect(rainPace(field, trenchMap, 1)).toBeCloseTo(weatherRules.mudPace);
    const hole = rainPonds(trenchMap).reduce((a, b) => (b.high - b.low > a.high - a.low ? b : a));
    expect(rainPace(hole, trenchMap, 1)).toBeLessThan(weatherRules.mudPace);
    expect(rainPace(hole, trenchMap, 1)).toBeLessThan(rainPace(hole, trenchMap, 0.2));
    // Off the boards on the flooded floor.
    const floor = floodStrips(trenchMap)[0],
      beside = { x: floor.x0 + 0.5, z: (floor.z0 + floor.z1) / 2 };
    expect(onDuckboard(beside, trenchMap)).toBe(false);
    expect(rainPace(beside, trenchMap, 1)).toBeCloseTo(weatherRules.trenchWade);
  });

  test("a rainy match is slower going than a dry one, but the same everywhere it was", () => {
    const walk = (rain: boolean) => {
      const g = new Game(new WorldCollision(trenchMap), false, 3000, 7, undefined, { map: trenchMap, rain });
      const p = g.players[0],
        start = { x: p.x, z: p.z };
      for (let i = 0; i < 60; i++) g.step({ ...idle(), x: 0, z: 1 });
      return Math.hypot(p.x - start.x, p.z - start.z);
    };
    const dry = walk(false),
      wet = walk(true);
    expect(wet).toBeLessThan(dry);
    expect(wet).toBeGreaterThan(dry * 0.55);
  });

  test("footsteps squelch in the rain and splash where water stands", () => {
    const board = duckboards(trenchMap)[0];
    expect(footSurface(board, trenchMap, undefined, 1)).toBe("wood");
    expect(footSurface({ x: -30, z: 63 }, trenchMap, undefined, 1)).toBe("sludge");
    const hole = rainPonds(trenchMap)[0];
    expect(footSurface(hole, trenchMap, undefined, 1)).toBe("splash");
    expect(footSurface({ x: -30, z: 63 }, trenchMap)).toBe("mud");
  });

  test("the rain look is darker and closer than Ypres's dry dawn", () => {
    const dry = lookFor(trenchMap),
      wet = lookFor(trenchMap, true);
    expect(wet.sun.intensity).toBeLessThan(dry.sun.intensity);
    expect(wet.sun.shadowStrength).toBeLessThan(dry.sun.shadowStrength);
    expect(wet.fog.start).toBeLessThan(dry.fog.start);
    expect(lookFor({ id: "verdun" }, true)).toBe(lookFor({ id: "verdun" }));
  });

  test("drops behind the eye are left out, and no other", () => {
    const all: RainDrop[] = [],
      ahead: RainDrop[] = [],
      kept: RainDrop[] = [],
      eye = { x: 10, y: 3, z: -4 };
    const n = rainDrops(eye, 40, 1600, all);
    for (const d of all.slice(0, n)) if (d.x - eye.x >= -0.8) kept.push(d);
    const m = rainDrops(eye, 40, 1600, ahead, { x: 1, y: 0, z: 0 });
    expect(ahead.slice(0, m)).toEqual(kept);
    expect(m).toBeLessThan(n * 0.65);
    // A streak that begins behind the eye and could end before it is kept.
    expect(Math.max(...all.slice(0, n).map((d) => d.length))).toBeLessThanOrEqual(0.8);
  });

  test("drops wrap round the viewer and never fill the view", () => {
    const out: RainDrop[] = [],
      eye = { x: 10, y: 3, z: -4 };
    const n = rainDrops(eye, 12.5, 800, out);
    expect(n).toBeGreaterThan(700);
    for (const d of out.slice(0, n)) {
      expect(Math.abs(d.x - eye.x)).toBeLessThanOrEqual(13);
      expect(Math.abs(d.z - eye.z)).toBeLessThanOrEqual(13);
      expect(Math.hypot(d.x - eye.x, d.y - eye.y, d.z - eye.z)).toBeGreaterThanOrEqual(0.6);
    }
  });
});
