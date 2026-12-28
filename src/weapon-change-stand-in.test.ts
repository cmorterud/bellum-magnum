import { expect, test } from "vitest";
import type * as pc from "playcanvas";
import { modelScene } from "../tools/model-scene";
import { factions } from "./loadouts";
import { bakeStandInSoon, stepStandIn } from "./render/casualties";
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

test("in a battle a stand-in is made a step a frame, one kit at a time, the same as at once", () => {
  const { r, p, destroy } = modelScene("german");
  const made = new Map<string, unknown[]>();
  try {
    r.app.graphicsDevice ??= {};
    r.distantSoldiers = {
      bake: (key: string, ...from: unknown[]) => made.set(key, from),
      *bakeSteps(key: string, ...from: unknown[]) {
        yield;
        yield;
        made.set(key, from);
      },
    };
    expect(bakeStandInSoon(r, p, "soon")).toBe(false);
    bakeStandInSoon(r, p, "another");
    stepStandIn(r);
    stepStandIn(r);
    expect(made.size).toBe(0);
    stepStandIn(r);
    expect([...made.keys()]).toEqual(["soon"]);
    // The next may start.
    expect(r.standInWork).toBeUndefined();
    const [joints, parts] = made.get("soon") as [{ body: pc.Mat4 }, { world: pc.Mat4 }[]];
    // Taken as he stood: he walks on while it is made.
    expect(parts.length).toBeGreaterThan(5);
    const was = joints.body.getTranslation().x;
    r.people[p.id].translate(5, 0, 0);
    expect(r.soldiers[p.id].body.getWorldTransform().getTranslation().x).toBeCloseTo(was + 5);
    expect(joints.body.getTranslation().x).toBe(was);
  } finally {
    destroy();
  }
});
