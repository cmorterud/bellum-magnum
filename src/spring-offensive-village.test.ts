import { expect, it } from "vitest";
import { springOffensiveMap as map, springOffensiveVillage as villageOf } from "./spring-offensive-map";
import { blocked, groundHeight, type MapDefinition } from "./map";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import { artilleryExplosionProfile, runtimeMap } from "./destruction";
import { kitStanding } from "./kit-collapse";
import { buildKitHouse } from "./house-kit";
import { cottage } from "./house-kit-plans";
import { ruinKitHouse } from "./kit-ruin";
const village = villageOf();

const ids = new Set(map.boxes.map((b) => b.id));

it("builds the village from kit houses on level plots, every one but the barn a ruin", () => {
  expect(village.length).toBe(7);
  for (const house of village) {
    const b = house.building;
    expect(b.kit, b.id).toBeDefined();
    // Roofs are gone from every house but the farm barn, the one roof left
    // standing; a ceiling left over a ruin rests on walls, never on a roof.
    expect(
      house.parts.some((p) => p.architecture?.part === "roof"),
      b.id,
    ).toBe(b.id === "so-farm-barn");
    if (b.id !== "so-farm-barn")
      for (const p of house.parts.filter((q) => !q.walkable && (q.architecture?.part === "ceiling" || q.architecture?.part === "floor")))
        expect(
          p.supports!.every((s) => house.parts.find((q) => q.id === s)?.architecture?.part === "wall"),
          p.id,
        ).toBe(true);
    let low = Infinity,
      high = -Infinity;
    for (let dx = -b.w / 2; dx <= b.w / 2; dx += 0.5)
      for (let dz = -b.d / 2; dz <= b.d / 2; dz += 0.5) {
        const y = groundHeight(b.x + dx, b.z + dz, { ...map, boxes: [] });
        low = Math.min(low, y);
        high = Math.max(high, y);
      }
    expect(high - low, b.id + " plot is not level").toBeLessThan(0.06);
    expect(Math.abs(b.baseY - high), b.id).toBeLessThan(0.01);
  }
  // One house on the Grande Rue (west) and the mairie (east) keep an upper
  // floor each, and the stairs to it.
  const upper = village.filter((h) => h.building.stories > 1);
  expect(upper.map((h) => h.building.id)).toEqual(["so-grande-rue-1", "so-mairie"]);
  for (const h of upper)
    expect(
      h.building.kit!.routes[1].some((r) => r.length > 0 && r.every((id) => ids.has(id))),
      h.building.id,
    ).toBe(true);
});

it("leaves nothing floating: every piece still stands at the start of a match", () => {
  const runtime = runtimeMap(map);
  for (const house of village) {
    const kit = runtime.buildings!.find((b) => b.id === house.building.id)!.kit!;
    const { standing } = kitStanding(runtime, kit);
    const loose = kit.parts.filter((id) => !standing.has(id));
    expect(loose, house.building.id).toEqual([]);
    for (const p of house.parts) for (const s of p.supports ?? []) expect(ids.has(s), `${p.id} rests on missing ${s}`).toBe(true);
  }
});

it("keeps doorways clear and raised navigation over a floor", () => {
  for (const house of village) {
    const kit = house.building.kit!;
    const rubble = map.boxes.filter((b) => b.id!.startsWith("kit-" + house.building.id + "-ruin-rubble"));
    for (const r of rubble) {
      expect(r.h).toBeLessThanOrEqual(1.6);
      for (const d of kit.doorways) {
        const gap = Math.hypot(Math.max(0, Math.abs(d.x - r.x) - r.w / 2), Math.max(0, Math.abs(d.z - r.z) - r.d / 2));
        expect(gap, r.id).toBeGreaterThanOrEqual(0.89);
      }
    }
    for (const e of kit.entrances) expect(blocked(e.x, e.z, 0.4, map), `${house.building.id} entrance ${e.x},${e.z}`).toBe(false);
    const b = house.building;
    for (const n of map.navigationPoints!) {
      if (n.y === undefined || Math.abs(n.x - b.x) > b.w / 2 || Math.abs(n.z - b.z) > b.d / 2) continue;
      expect(n.y - b.baseY, `${b.id} node ${n.x},${n.z}`).toBeLessThan(b.stories * 3.4);
    }
  }
});

it("ruins a kit house the same way every time and drops only what lost its support", () => {
  const build = () => {
    const m = {
      id: "village",
      width: 40,
      depth: 40,
      boxes: [],
      sectors: [],
      spawn: { blue: { x: -15, z: 0 }, red: { x: 15, z: 0 } },
    } as unknown as MapDefinition;
    const built = buildKitHouse(m, cottage, { id: "c", x: 0, z: 0, baseY: 0 });
    const whole = built.parts.length;
    const ruin = ruinKitHouse(m, built, { keepLevels: 1, seed: 5 });
    return { m, built, whole, ruin };
  };
  const a = build(),
    b = build();
  expect(a.built.parts.map((p) => p.id! + p.h)).toEqual(b.built.parts.map((p) => p.id! + p.h));
  expect(a.ruin.removed.size).toBeGreaterThan(10);
  expect(a.built.parts.length).toBeLessThan(a.whole);
  // The chimney still stands over the ruin.
  expect(a.built.parts.some((p) => p.id!.includes("chimney"))).toBe(true);
  expect(a.m.boxes.filter((x) => a.ruin.removed.has(x.id!))).toEqual([]);
});

it("shelters a soldier under a ruin's kept ceiling from a shell bursting on it, until the ceiling is broken", () => {
  const ceiling = village.find((h) => h.building.id === "so-bakery")!.parts.find((p) => p.architecture?.part === "ceiling")!;
  const g = new Game(new WorldCollision(map), false, 6000, 3, undefined, { map, ambientArtillery: false, humanPlayerIds: [] });
  const p = g.players[0];
  const live = g.map.boxes.find((b) => b.id === ceiling.id)!;
  // Stand a soldier on the floor under the ceiling bay, away from walls.
  p.x = live.x;
  p.z = live.z;
  p.y = groundHeight(p.x, p.z, g.map);
  p.hp = 100;
  p.protectedUntil = 0;
  const burst = { x: live.x + 0.6, y: (live.baseY ?? 0) + live.h + 0.05, z: live.z + 0.4 };
  const before = p.hp;
  g.explode(burst, -1, null, { ...artilleryExplosionProfile, craterRadius: 0, craterDepth: 0, terrainReach: 0, structuralDamage: 0 });
  expect(p.hp).toBe(before);
  // With the boards gone the same burst reaches him.
  g.explode(burst, -1, null, {
    ...artilleryExplosionProfile,
    damage: 0,
    craterRadius: 0,
    craterDepth: 0,
    terrainReach: 0,
    structuralDamage: 1000,
    structuralRadius: 0.5,
  });
  expect(g.map.destruction!.objects[ceiling.id!].hp).toBe(0);
  g.step(idle());
  g.step(idle());
  g.explode(burst, -1, null, { ...artilleryExplosionProfile, craterRadius: 0, craterDepth: 0, terrainReach: 0, structuralDamage: 0 });
  expect(p.hp).toBeLessThan(before);
});
