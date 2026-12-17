import { describe, expect, test } from "vitest";
import { battlefields } from "./battlefields";
import { deformExplosion, runtimeMap, type ExplosionProfile } from "./destruction";
import { advanceFires, burnable, createFires, fireLook, fireRules, igniteFromChange } from "./timber-fire";

const flame: ExplosionProfile = {
  kind: "flame",
  radius: 0,
  damage: 0,
  structuralRadius: 1.3,
  structuralDamage: 8,
  craterRadius: 0,
  craterDepth: 0,
  terrainReach: 0,
};
const bite: ExplosionProfile = {
  kind: "flame",
  radius: 0,
  damage: 0,
  structuralRadius: fireRules.reach,
  structuralDamage: fireRules.bite,
  craterRadius: 0,
  craterDepth: 0,
  terrainReach: 0,
};
const setup = () => {
  const map = runtimeMap(battlefields.find((m) => m.id === "trenches")!);
  const wood = Object.values(map.destruction!.objects).find((o) => burnable(o.original) && o.stage === 0)!;
  return { map, wood, at: { x: wood.original.x, y: (wood.original.baseY ?? 0) + wood.original.h / 2, z: wood.original.z } };
};

describe("timber fire", () => {
  test("a flamethrower lights the timber it scorches; it flames, smoulders and goes out", () => {
    const { map, wood, at } = setup(),
      fires = createFires();
    const change = deformExplosion(map, at, flame, () => 1)!;
    expect(change.objects.some((o) => o.id === wood.id)).toBe(true);
    const lit = igniteFromChange(fires, map, change, 100);
    expect(lit.map((f) => f.object)).toContain(wood.id);
    const f = lit.find((x) => x.object === wood.id)!;
    expect(fireLook(f, 100 + 300).flame).toBeGreaterThan(0.5);
    expect(fireLook(f, f.flamesUntil + 10).flame).toBe(0);
    expect(fireLook(f, f.flamesUntil + 10).smoke).toBeGreaterThan(0);
    advanceFires(fires, f.outAt, () => {});
    expect(fires.list.find((x) => x.id === f.id)).toBeUndefined();
  });
  test("while it flames it eats the timber it sits on", () => {
    const { map, wood, at } = setup(),
      fires = createFires();
    igniteFromChange(fires, map, deformExplosion(map, at, flame, () => 1)!, 0);
    const before = wood.hp;
    for (let tick = 1; tick < fireRules.flameTicks; tick++)
      advanceFires(fires, tick, (f) => {
        const c = deformExplosion(map, f, bite, () => 1);
        if (c) {
          c.kind = "fire";
          igniteFromChange(fires, map, c, tick);
        }
      });
    expect(wood.hp).toBeLessThan(before);
    expect(wood.stage).toBe(2);
  });
  test("shells light only some of the timber they smash, the same way every time", () => {
    const fires = createFires(),
      { map } = setup();
    const smashed = Object.values(map.destruction!.objects)
      .filter((o) => burnable(o.original))
      .slice(0, 40);
    const change = { kind: "artillery", objects: smashed.map((o) => ({ id: o.id, hp: 0, stage: 2 })) } as never;
    const lit = igniteFromChange(fires, map, change, 500).length;
    const again = igniteFromChange(createFires(), map, change, 500).length;
    expect(lit).toBe(again);
    expect(lit).toBeGreaterThan(0);
    expect(fires.list.length).toBeLessThanOrEqual(fireRules.max);
    // A rifle or a collapse lights nothing; a shell that only chips timber lights nothing.
    expect(igniteFromChange(createFires(), map, { ...(change as object), kind: "rifle" } as never, 500)).toEqual([]);
    expect(
      igniteFromChange(
        createFires(),
        map,
        { kind: "artillery", objects: smashed.map((o) => ({ id: o.id, hp: 10, stage: 1 })) } as never,
        500,
      ),
    ).toEqual([]);
  });
  test("never more than the cap; the oldest goes out", () => {
    const { map } = setup(),
      fires = createFires();
    const wood = Object.values(map.destruction!.objects)
      .filter((o) => burnable(o.original))
      .slice(0, 20);
    igniteFromChange(fires, map, { kind: "flame", objects: wood.map((o) => ({ id: o.id, hp: 1, stage: 1 })) } as never, 0);
    expect(fires.list.length).toBe(fireRules.max);
    expect(fires.list[0].object).toBe(wood[20 - fireRules.max].id);
  });
});
