import { describe, expect, it } from "vitest";
import { battlefields } from "./battlefields";
import { coastDistance, groundHeight, terrainCut } from "./map";
import { artilleryExplosionProfile, runtimeMap, terrainPatchSize } from "./destruction";
import { Game } from "./simulation";
import { botCommand } from "./bot-brain";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import { springOffensiveMap } from "./spring-offensive-map";
import { gallipoliMap } from "./gallipoli-map";
import { villageMap } from "./village-map";
import { chunkDistance, ScatterField, scatterKindsFor, scatterMesh, scatterRules } from "./ground-scatter";
import { ScatterRing } from "./scatter-ring";

describe("ground scatter kinds", () => {
  it("gives every map with ground between four and nine kinds, and the airship none", () => {
    for (const map of battlefields) {
      const kinds = scatterKindsFor(map);
      if (map.sky) expect(kinds).toHaveLength(0);
      else {
        expect(kinds.length, map.id).toBeGreaterThanOrEqual(4);
        expect(kinds.length, map.id).toBeLessThanOrEqual(scatterRules.kinds);
        expect(new Set(kinds.map((k) => k.shape)).size, map.id).toBe(kinds.length);
      }
    }
  });
  it("builds a small, well-formed mesh for every kind", () => {
    for (const map of battlefields)
      for (const kind of scatterKindsFor(map)) {
        const mesh = scatterMesh(kind),
          vertices = mesh.positions.length / 3;
        expect(mesh.normals.length).toBe(mesh.positions.length);
        expect(mesh.colors.length).toBe(vertices * 4);
        expect(mesh.indices.length % 3).toBe(0);
        expect(Math.max(...mesh.indices)).toBeLessThan(vertices);
        // Small enough to draw thousands of: under 200 triangles a piece.
        expect(mesh.indices.length / 3, `${map.id} ${kind.id}`).toBeLessThan(200);
        expect(mesh.positions.every(Number.isFinite)).toBe(true);
      }
  });
});

describe("ground scatter placement", () => {
  it("places the same pieces in the same chunk every time", () => {
    const map = runtimeMap(springOffensiveMap);
    const a = new ScatterField(map).build(-5, 2),
      b = new ScatterField(map).build(-5, 2);
    expect(a.counts).toEqual(b.counts);
    a.matrices.forEach((m, k) => expect([...m]).toEqual([...b.matrices[k]]));
    expect(a.counts.reduce((x, y) => x + y, 0)).toBeGreaterThan(0);
  });
  it("keeps pieces off boxes, out of the sea and on the ground", () => {
    for (const source of [villageMap, gallipoliMap]) {
      const map = runtimeMap(source),
        field = new ScatterField(map);
      let pieces = 0;
      for (let ix = -6; ix < 6; ix++)
        for (let iz = -6; iz < 6; iz++) {
          const chunk = field.build(ix, iz);
          for (const centres of chunk.centres)
            for (let i = 0; i < centres.length; i += 3) {
              const x = centres[i],
                y = centres[i + 1],
                z = centres[i + 2];
              pieces++;
              expect(map.boxes.some((b) => Math.abs(x - b.x) < b.w / 2 && Math.abs(z - b.z) < b.d / 2)).toBe(false);
              if (map.coast) expect(coastDistance(x, z, map)).toBeGreaterThan(1);
              expect(Math.abs(y - groundHeight(x, z, map))).toBeLessThan(1e-4);
            }
        }
      expect(pieces, source.id).toBeGreaterThan(500);
    }
  });
  it("grows weeds against walls and hangs turf only where the ground breaks off", () => {
    const map = runtimeMap(springOffensiveMap),
      field = new ScatterField(map),
      weeds = field.kinds.findIndex((k) => k.foot),
      lips = field.kinds.findIndex((k) => k.lip);
    let grown = 0,
      hung = 0;
    for (let ix = -5; ix < 5; ix++)
      for (let iz = -4; iz < 4; iz++) {
        const chunk = field.build(ix, iz);
        for (let i = 0; i < chunk.counts[weeds]; i++) {
          const [x, , z] = chunk.centres[weeds].slice(i * 3);
          grown++;
          expect(map.boxes.some((b) => Math.abs(x - b.x) < b.w / 2 + 0.5 && Math.abs(z - b.z) < b.d / 2 + 0.5)).toBe(true);
        }
        for (let i = 0; i < chunk.counts[lips]; i++) {
          const m = chunk.matrices[lips].slice(i * 16, i * 16 + 16),
            along = Math.hypot(m[0], m[2]) || 1;
          hung++;
          const y = groundHeight(m[12], m[14], map);
          expect(y - groundHeight(m[12] + (m[0] / along) * 0.35, m[14] + (m[2] / along) * 0.35, map)).toBeGreaterThan(0.25);
        }
      }
    expect(grown).toBeGreaterThan(100);
    expect(hung).toBeGreaterThan(50);
  });
  it("refills a shelled chunk on the new ground, leaving only what survives a blast in the cut", () => {
    const source = springOffensiveMap;
    const g = new Game(new WorldCollision(source), false, 1000, 12345, undefined, { map: source, ambientArtillery: false });
    const field = new ScatterField(g.map),
      ring = new ScatterRing(field);
    const at = { x: -40, z: 12 };
    ring.update(at.x, 1.7, at.z, Infinity);
    const key = `${Math.floor(at.x / terrainPatchSize)},${Math.floor(at.z / terrainPatchSize)}`;
    expect(field.has(key)).toBe(true);
    g.explode({ ...at, y: groundHeight(at.x, at.z, g.map) + 0.02 }, -1, null, artilleryExplosionProfile);
    expect(terrainCut(at.x, at.z, g.map)).toBeGreaterThan(scatterRules.cutDepth);
    ring.invalidate([key]);
    expect(field.has(key)).toBe(false);
    expect(ring.update(at.x, 1.7, at.z, Infinity)).toBe(true);
    const chunk = field.get(key)!;
    field.kinds.forEach((kind, k) => {
      const centres = chunk.centres[k];
      for (let i = 0; i < centres.length; i += 3) {
        const x = centres[i],
          y = centres[i + 1],
          z = centres[i + 2];
        expect(Math.abs(y - groundHeight(x, z, g.map))).toBeLessThan(1e-4);
        if (!kind.blastProof) expect(terrainCut(x, z, g.map)).toBeLessThanOrEqual(scatterRules.cutDepth);
      }
    });
  });
  it("never touches the simulation: a seeded battle plays out the same with scatter built every tick", () => {
    const play = (scatter: boolean) => {
      const source = springOffensiveMap;
      const g = new Game(new WorldCollision(source), true, 400, 4242, undefined, { map: source, humanPlayerIds: [] });
      const ring = scatter ? new ScatterRing(new ScatterField(g.map)) : undefined;
      for (let t = 0; t < 150; t++) {
        g.step(g.players[0].hp > 0 ? botCommand(g, g.players[0]) : idle());
        const p = g.players[t % g.players.length];
        ring?.update(p.x, p.y + 1.6, p.z, 2);
      }
      return JSON.stringify([g.tick, g.events, g.snapshot()]);
    };
    expect(play(true)).toBe(play(false));
  }, 30000);
});

describe("ground scatter ring", () => {
  it("draws only pieces within the radius, shrinking them toward its edge", () => {
    const map = runtimeMap(villageMap),
      ring = new ScatterRing(new ScatterField(map));
    // In the coal yards, where grass and flowers grow; the streets are bare.
    const eye = { x: 116, y: 1.7, z: -14 };
    expect(ring.update(eye.x, eye.y, eye.z, Infinity)).toBe(true);
    expect(ring.total()).toBeGreaterThan(1000);
    let edge = 0;
    ring.counts.forEach((count, k) => {
      expect(count).toBeLessThanOrEqual(ring.capacity[k]);
      const data = ring.data[k];
      for (let i = 0; i < count; i++) {
        const o = i * 16,
          x = data[o + 12],
          y = data[o + 13],
          z = data[o + 14];
        const d = Math.hypot(x - eye.x, y - eye.y, z - eye.z);
        expect(d).toBeLessThan(scatterRules.radius + 0.5);
        const scale = Math.hypot(data[o], data[o + 1], data[o + 2]);
        if (d > scatterRules.radius - 1) {
          edge++;
          expect(scale).toBeLessThan(0.5);
        }
      }
    });
    expect(edge).toBeGreaterThan(0);
  });
  it("skips work until the eye moves a step, and fills nearest chunks first, a little a frame", () => {
    const map = runtimeMap(villageMap),
      ring = new ScatterRing(new ScatterField(map));
    let clock = 0;
    const now = () => (clock += 0.5);
    ring.update(0, 1.7, 0, 2.5, now);
    // Not one whole chunk in the first few steps, however small the budget.
    expect(ring.field.cached()).toBe(0);
    while (!ring.field.cached()) ring.update(0, 1.7, 0, 2.5, now);
    expect(ring.field.has("0,0") || ring.field.has("-1,-1") || ring.field.has("-1,0") || ring.field.has("0,-1")).toBe(true);
    ring.update(0, 1.7, 0, Infinity);
    expect(ring.update(0.2, 1.7, 0.2, Infinity)).toBe(false);
    expect(ring.update(2, 1.7, 0, Infinity)).toBe(true);
  });
  it("has laid out what a walker comes up to before it is in reach", () => {
    const ring = new ScatterRing(new ScatterField(runtimeMap(villageMap)));
    ring.update(0, 1.7, 0, Infinity);
    const { radius, chunk: size, ahead, step } = scatterRules,
      x = ahead - step;
    for (let ix = Math.floor((x - radius) / size); ix <= Math.floor((x + radius) / size); ix++)
      for (let iz = Math.floor(-radius / size); iz <= Math.floor(radius / size); iz++)
        if (chunkDistance(ix, iz, x, 0) <= radius) expect(ring.field.has(`${ix},${iz}`), `${ix},${iz}`).toBe(true);
  });
  it("keeps a shelled chunk in the ring until it is laid out again", () => {
    const ring = new ScatterRing(new ScatterField(runtimeMap(springOffensiveMap)));
    ring.update(-40, 1.7, 12, Infinity);
    const all = ring.total(),
      clock = () => 0;
    ring.invalidate(["-5,1"]);
    expect(ring.field.has("-5,1")).toBe(false);
    ring.update(-41, 1.7, 12, 0, clock);
    ring.update(-40, 1.7, 12, 0, clock);
    expect(ring.field.has("-5,1")).toBe(false);
    expect(ring.total()).toBe(all);
    ring.update(-40, 1.7, 12, Infinity);
    expect(ring.field.has("-5,1")).toBe(true);
    expect(ring.total()).toBe(all);
  });
  it("fades every piece by its own distance, also where whole chunks are copied", () => {
    const ring = new ScatterRing(new ScatterField(runtimeMap(springOffensiveMap))),
      eye = { x: -38, y: 1.7, z: 9 };
    ring.update(eye.x, eye.y, eye.z, Infinity);
    ring.field.kinds.forEach((kind, k) => {
      const reach = Math.min(scatterRules.radius, kind.reach ?? scatterRules.radius),
        size = new Map<string, number>();
      for (let ix = -11; ix < 2; ix++)
        for (let iz = -5; iz < 7; iz++) {
          const chunk = ring.field.get(`${ix},${iz}`);
          for (let i = 0; chunk && i < chunk.counts[k]; i++)
            size.set(
              chunk.matrices[k].subarray(i * 16 + 12, i * 16 + 15).join(),
              Math.hypot(...chunk.matrices[k].subarray(i * 16, i * 16 + 3)),
            );
        }
      for (let i = 0; i < ring.counts[k]; i++) {
        const m = ring.data[k].subarray(i * 16, i * 16 + 16),
          d = Math.hypot(m[12] - eye.x, m[13] - eye.y, m[14] - eye.z);
        const full = size.get(m.subarray(12, 15).join())!;
        expect(Math.hypot(m[0], m[1], m[2])).toBeCloseTo(full * Math.min(1, (reach - d) / scatterRules.fade), 3);
      }
    });
  });
  it("places half as many pieces at low density", () => {
    const map = runtimeMap(villageMap);
    const full = new ScatterRing(new ScatterField(map)),
      low = new ScatterRing(new ScatterField(map, scatterRules.lowDensity));
    full.update(-40, 1.7, -30, Infinity);
    low.update(-40, 1.7, -30, Infinity);
    expect(low.total()).toBeLessThan(full.total() * 0.65);
    expect(low.total()).toBeGreaterThan(full.total() * 0.35);
  });
});
