import { expect, test } from "vitest";
import { modelScene } from "../tools/model-scene";
import { factions } from "./loadouts";
import type { Soldier } from "./sim-types";
import { visualWeapon } from "./weapon-handling";

// A distant soldier's stand-in is baked from the model he has now, and halfway
// through a weapon change that model still holds the old weapon. Posed as the
// new one, a Luger's toggle, it stopped the frame (Nimy, 2026-12-28).
test("a man drawing his Luger is baked with the rifle still in his hands", () => {
  const { r, p: rifleman, destroy } = modelScene("german"),
    drawing = {
      ...rifleman,
      weapon: "pistol",
      weaponId: factions.german.pistol,
      weaponChange: { tick: 100, from: rifleman.weapon, fromId: rifleman.weaponId, fromSlot: "primary", startLower: 0 },
    } as Soldier,
    baked: string[] = [];
  try {
    r.distantSoldiers = { bake: (key: string) => baked.push(key) };
    expect(() => r.bakeStandIn(drawing, "new")).toThrow("setLocalEulerAngles");
    r.bakeStandIn(visualWeapon(drawing, 101), "old");
    expect(baked).toEqual(["old"]);
  } finally {
    destroy();
  }
});
