import { describe, expect, it } from "vitest";
import { landmarkMeshes } from "./landmark-shapes";
import type { ArchitectureMesh } from "./architecture-geometry";
import { groundHeight, walkSegment, type MapDefinition } from "./map";
import { mapTraits } from "./map-traits";
import { mapCard } from "./maps/cards";
import { mapScenes } from "./maps/scenes";
import { souvilleGate } from "./maps/verdun/gate";
import { monumentClear, monumentMeshes } from "./monuments";
import { gable, gableTop, virginStance } from "./set-piece-shapes";
import { siegeGunMeshes } from "./siege-gun-shapes";
import { siegeGunRules, siegeHeard, siegeMuzzle, siegeReports, siegeShotAt, type SiegeGun } from "./siege-guns";
import { skylineAt, skylineMesh } from "./skylines";
import { springOffensiveMap } from "./spring-offensive-map";
import { statueFall, statueRules } from "./statue-fall";
import { trenchMap } from "./ypres-map";
import { verdunMap } from "./verdun-map";

const triangles = (sheets: ArchitectureMesh[]) => sheets.reduce((n, m) => n + m.indices.length / 3, 0);
// Every triangle faces the way its normals say, and nothing is NaN.
function sound(sheets: ArchitectureMesh[]) {
  let wrong = 0;
  for (const { positions: p, normals: n, indices } of sheets) {
    expect(p.every(Number.isFinite)).toBe(true);
    for (let i = 0; i < indices.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => indices[i + k] * 3),
        u = [0, 1, 2].map((k) => p[b + k] - p[a + k]),
        v = [0, 1, 2].map((k) => p[c + k] - p[a + k]),
        cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      if (cross[0] * n[a] + cross[1] * n[a + 1] + cross[2] * n[a + 2] < -1e-6) wrong++;
    }
  }
  expect(wrong).toBe(0);
}
const guns: [string, MapDefinition, number][] = [
  ["Verdun", verdunMap, 1],
  // One for each side, for a co-op squad to raid (src/squad-job.ts).
  ["Spring Offensive", springOffensiveMap, 2],
];

describe("siege guns", () => {
  it.each(guns)("%s's stand solid on open ground, out of the way of flags and spawns", (_, map, count) => {
    const own = map.boxes.filter((b) => b.id?.startsWith("siege-gun-"));
    expect(map.siegeGuns).toHaveLength(count);
    expect(own.length).toBeGreaterThan(0);
    for (const b of own) {
      for (const other of map.boxes)
        if (!own.includes(other) && !other.walkable)
          expect(
            Math.abs(b.x - other.x) < (b.w + other.w) / 2 && Math.abs(b.z - other.z) < (b.d + other.d) / 2,
            `${b.id} in ${other.id}`,
          ).toBe(false);
      for (const s of map.sectors) expect(Math.hypot(s.x - b.x, s.z - b.z)).toBeGreaterThan(9 + b.w / 2);
      // Level enough that neither end is buried or hangs in the air.
      const feet = [-1, 1].flatMap((u) => [-1, 1].map((v) => groundHeight(b.x + (u * b.w) / 2, b.z + (v * b.d) / 2, map)));
      expect(Math.max(...feet) - Math.min(...feet)).toBeLessThan(0.6);
    }
  });
  it("fire on a timetable every page can read from the tick", () => {
    const gun: SiegeGun = { model: "railway-gun", x: 0, z: 0, facing: 1, first: 10, every: 40 };
    expect(siegeShotAt(gun, 299)).toBeUndefined();
    expect(siegeShotAt(gun, 300)).toBe(300);
    expect(siegeShotAt(gun, 1499)).toBe(300);
    expect(siegeShotAt(gun, 1500)).toBe(1500);
    // Heard once a shot, and not at all by a page that came to it late.
    expect(siegeReports([gun], 299, gun)).toHaveLength(0);
    expect(siegeReports([gun], 301, gun)).toHaveLength(1);
    expect(siegeReports([gun], 302, gun)).toHaveLength(0);
    expect(siegeReports([gun], 1520, gun)).toHaveLength(0);
    expect(siegeReports([gun], 2700, { x: 340, z: 0 })[0].delay).toBeCloseTo(1);
    expect(siegeHeard(gun, { x: 100, z: 0 }).level).toBeLessThan(siegeHeard(gun, { x: 20, z: 0 }).level);
  });
  it.each(["howitzer-42cm", "railway-gun"] as const)("%s is drawn sound, light and inside its colliders", (model) => {
    const { carriage, barrel } = siegeGunMeshes(model);
    sound([...carriage, ...barrel]);
    expect(triangles([...carriage, ...barrel])).toBeLessThan(6000);
    // The drawn barrel ends where the flash comes out.
    const top = Math.max(...barrel.flatMap((m) => m.positions.filter((_, i) => i % 3 === 1)));
    expect(top).toBeGreaterThan(siegeGunRules[model].barrel - 0.5);
    expect(top).toBeLessThan(siegeGunRules[model].barrel + 0.5);
    expect(siegeMuzzle({ model, x: 0, z: 0, facing: -1, first: 0, every: 1 }, 0).dir.x).toBeLessThan(0);
  });
});

describe("skylines", () => {
  it("stand past the edge of the ground, each on one map only, and on what is cut out of it or fought over again by night", () => {
    const used = Object.entries(mapScenes).flatMap(([id, s]) =>
      s?.skyline && !mapCard(id)?.phone && !mapTraits({ id }).horde ? [s.skyline] : [],
    );
    expect(new Set(used).size).toBe(used.length);
    expect(used.sort()).toEqual(Object.keys(skylineAt).sort());
  });
  it.each([
    ["cloth-hall", trenchMap],
    ["basilica", springOffensiveMap],
    ["douaumont", verdunMap],
  ] as const)("%s is one light mesh", (kind, map) => {
    const mesh = skylineMesh(map, kind);
    sound([mesh]);
    expect(triangles([mesh])).toBeLessThan(9000);
  });
});

describe("the fort gate at Verdun", () => {
  it("closes the French end of the field, solid, with no tree through it", () => {
    expect(souvilleGate.x).toBe(-verdunMap.playArea!.width / 2);
    const solid = verdunMap.boxes.filter((b) => b.id?.startsWith("souville-gate-"));
    // One unbroken front from end to end, that no soldier walks through.
    for (let z = -30.5; z <= 30.5; z += 0.5) expect(solid.some((b) => Math.abs(souvilleGate.z + z - b.z) <= b.d / 2)).toBe(true);
    for (const z of [-28, 0, 17])
      expect(walkSegment({ x: -146, z: souvilleGate.z + z }, { x: -153, z: souvilleGate.z + z }, verdunMap)).toBe(false);
    for (const t of verdunMap.vegetation!) expect(t.x < -138 && Math.abs(t.z - souvilleGate.z) < 32, t.id).toBe(false);
    expect(monumentClear(souvilleGate, souvilleGate.x, souvilleGate.z)).toBe(true);
    expect(monumentClear(souvilleGate, 0, 0)).toBe(false);
    const { stone, soil } = monumentMeshes(verdunMap, { kind: "fort-gate", ...souvilleGate });
    sound([...stone, ...soil]);
    expect(triangles([...stone, ...soil])).toBeLessThan(9000);
  });
});

describe("the churches", () => {
  const piece = (map: MapDefinition, id: string) => map.boxes.find((b) => b.id === id)!;
  it("hangs the Virgin on the dome, and the dome on the tower", () => {
    const virgin = piece(springOffensiveMap, "so-church-tower-virgin"),
      dome = piece(springOffensiveMap, "so-church-tower-dome");
    expect(virgin.supports).toEqual([dome.id]);
    for (const id of dome.supports!) expect(piece(springOffensiveMap, id)).toBeDefined();
    for (const b of [virgin, dome]) sound(landmarkMeshes(b, b.h, 0)!);
    // She leans out over the street, wholly inside the box that falls with her.
    const p = landmarkMeshes(virgin, virgin.h, 0)!
      .filter((m) => m.surface === "limewash")
      .flatMap((m) => Array.from(m.positions));
    const reach = p.filter((_, i) => i % 3 === 2);
    expect(Math.max(...reach)).toBeLessThan(virgin.d / 2 + 0.3);
    expect(Math.min(...reach)).toBeGreaterThan(-virgin.d / 2 - 0.7);
  });
  it("lets her fall from the tower as a thing falls, and lie where she comes down", () => {
    const stood = piece(springOffensiveMap, "so-church-tower-virgin"),
      rest = springOffensiveMap.moment!.leaves.find((b) => b.id === "so-fallen-virgin")!,
      stance = (b: typeof rest, base: number, lying: boolean) => {
        const { y, z, lean } = virginStance(b.h, b.d, lying);
        return { foot: { x: b.x, y: base + y, z: b.z + z }, lean };
      },
      to = stance(rest, groundHeight(rest.x, rest.z, springOffensiveMap), true),
      fall = statueFall(stance(stood, stood.baseY!, false), to),
      middle = (t: number) => {
        const { foot, lean } = fall.at(t);
        return { x: foot.x, y: foot.y + Math.cos(lean) * statueRules.middle, z: foot.z + Math.sin(lean) * statueRules.middle };
      };
    expect(fall.lands).toBeLessThan(springOffensiveMap.moment!.drop);
    const { delay, tips, gravity } = statueRules,
      dt = 0.05;
    for (let t = dt; t < fall.lands - dt; t += dt) {
      const [a, b, c] = [middle(t - dt), middle(t), middle(t + dt)];
      // Never thrown sideways, and never faster than her own weight takes her.
      expect(Math.hypot(c.x - a.x, c.z - a.z) / (2 * dt)).toBeLessThan(5);
      expect(c.y).toBeLessThanOrEqual(b.y + 1e-6);
      if (t > delay + tips + dt) expect((a.y - 2 * b.y + c.y) / dt ** 2).toBeCloseTo(-gravity, 3);
    }
    // No jump into the rubble at the end.
    const last = fall.at(fall.lands - 1e-4);
    expect(Math.hypot(last.foot.x - to.foot.x, last.foot.y - to.foot.y, last.foot.z - to.foot.z)).toBeLessThan(0.01);
    expect(last.lean).toBeCloseTo(to.lean, 2);
  });
  it("leaves heaps of its own stones that fill the boxes men hide behind", () => {
    for (const b of springOffensiveMap.moment!.leaves) {
      const meshes = landmarkMeshes(b, b.h, 0)!;
      sound(meshes);
      expect(triangles(meshes)).toBeLessThan(5000);
      if (!b.id!.includes("tower")) continue;
      const p = meshes.flatMap((m) => m.positions),
        top = Math.max(...p.filter((_, i) => i % 3 === 1));
      expect(top).toBeGreaterThan(b.h * 0.75);
      expect(top).toBeLessThan(b.h + 0.3);
      expect(Math.max(...p.filter((_, i) => i % 3 === 0))).toBeLessThan(b.w / 2 + 0.2);
    }
  });
  it("carries the head of Frezenberg's window on its two shoulders", () => {
    const head = piece(trenchMap, "landmark-G-gable-head");
    expect(head.supports).toHaveLength(2);
    for (const part of ["north", "south", "sill", "head"]) {
      const b = piece(trenchMap, `landmark-G-gable-${part}`);
      sound(landmarkMeshes(b, b.h, 0)!);
      expect(triangles(landmarkMeshes(b, b.h, 0)!)).toBeLessThan(2500);
    }
    // Its broken side stands lower than its whole one, and clears the window's head.
    expect(gableTop(-3)).toBeLessThan(gableTop(3));
    for (let u = -gable.light; u <= gable.light; u += 0.1) expect(gableTop(u)).toBeGreaterThan(gable.headFoot);
  });
});
