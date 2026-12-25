import { expect, it } from "vitest";
import { emplacementRules, type Emplacement } from "./emplacements";
import { gunLook, layForDrawing } from "./gun-look";

const gun = (extra: Partial<Emplacement> = {}) => ({ baseYaw: 1, yaw: 1, pitch: 0, ...extra }) as Emplacement;

it("keeps the mouse's look at a gun when an older tick comes back", () => {
  // The tick answers for where the mouse was; it has moved on since.
  const look = gunLook(gun(), { yaw: 1.3, pitch: 0.1 }, { yaw: 1.1, pitch: 0 });
  expect(look.yaw).toBeCloseTo(1.3, 10);
  expect(look.pitch).toBeCloseTo(0.1, 10);
});

it("stops the look at the ends of the gun's arc", () => {
  const look = gunLook(gun(), { yaw: 3, pitch: 1 }, { yaw: 1, pitch: 0 });
  expect(look.yaw).toBeCloseTo(1 + emplacementRules.traverse, 10);
  expect(look.pitch).toBe(emplacementRules.pitchMax);
});

it("leaves a field gun to its handwheels, and a soldier who plays himself to himself", () => {
  const soldier = { yaw: 1.05, pitch: 0.02 };
  expect(gunLook(gun({ field: {} as Emplacement["field"] }), { yaw: 1.4, pitch: 0 }, soldier)).toEqual(soldier);
  expect(gunLook(gun(), { yaw: 1.4, pitch: 0 }, soldier, true)).toEqual(soldier);
});

it("lays the gun with the mouse for a frame, and gives it back as the battle left it", () => {
  const mortar = gun({ mortar: { range: 60, bloom: 0 } });
  const back = layForDrawing(mortar, 1.2, 0.1)!;
  expect(mortar.yaw).toBeCloseTo(1.2, 10);
  back();
  expect(mortar).toMatchObject({ yaw: 1, pitch: 0 });
});
