import { expect, it } from "vitest";
import { WorldCollision } from "../collision-world";
import { artilleryExplosionProfile } from "../destruction";
import { Game } from "../simulation";
import { kitVillage as villageMap } from "../kit-village.fixture";
import { againstWall } from "./review-hooks";

// The website's collapse clip (tools/readme-set-pieces.mjs) showed a house that never fell.
it("knocks out a wing's bearing walls, so the house comes down", () => {
  const g = new Game(new WorldCollision(villageMap), false, 6000, 7, undefined, { map: villageMap, ambientArtillery: false });
  const { objects } = g.map.destruction!;
  const wing = g.map.buildings!.find((b) => b.id === "school")!.kit!.wings[0];
  const pin = {
    ...artilleryExplosionProfile,
    damage: 0,
    structuralDamage: 300,
    structuralRadius: 0.05,
    craterRadius: 0,
    craterDepth: 0,
    terrainReach: 0,
  };
  for (const id of wing.bearing) if (objects[id].stage !== 2) g.explode(againstWall(objects[id].original), -1, null, pin);
  expect(Object.keys(g.map.destruction!.failing ?? {}).length).toBeGreaterThan(20);
});
