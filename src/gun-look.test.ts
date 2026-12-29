import { expect, it } from "vitest";
import { emplacementRules, type Emplacement } from "./emplacements";
import { FieldGunLay, fieldGunLead, gunLook, layForDrawing } from "./gun-look";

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

const fieldGun = () => gun({ owner: -1, at: { x: 0, y: 0, z: 0 }, field: {} as Emplacement["field"] });

it("keeps the mouse's look at a field gun, but never far ahead of the gun", () => {
  const soldier = { yaw: 1.05, pitch: 0.02 };
  expect(gunLook(fieldGun(), { yaw: 1.4, pitch: 0 }, soldier).yaw).toBeCloseTo(1.4, 10);
  expect(gunLook(fieldGun(), { yaw: 3.5, pitch: 0 }, soldier).yaw).toBeCloseTo(1 + fieldGunLead, 10);
  expect(gunLook(fieldGun(), { yaw: -1.5, pitch: 0 }, soldier).yaw).toBeCloseTo(1 - fieldGunLead, 10);
});

it("turns a field gun to the mouse within a frame for a small move, and in under half a second for a flick", () => {
  const field = new FieldGunLay();
  const g = fieldGun();
  field.turn(g, 1, 0, 0);
  // A hundredth of a radian a 60th of a second is a brisk steady swing.
  for (let i = 1; i <= 20; i++) expect(field.turn(g, 1 + i * 0.01, 0, (i * 1000) / 60).yaw).toBeCloseTo(1 + i * 0.01, 10);
  let frames = 0;
  while (g.yaw < 2 - 1e-6 && frames < 100) field.turn(g, 2, 0, ((21 + frames++) * 1000) / 60);
  expect(frames).toBeLessThan(30);
});

it("draws a field gun ahead of its tick, and gives it back as the battle left it", () => {
  const field = new FieldGunLay();
  const g = fieldGun();
  layForDrawing(g, 1.02, 0, field, 0)();
  const back = layForDrawing(g, 1.02, 0, field, 16);
  expect(g.yaw).toBeCloseTo(1.02, 10);
  back();
  expect(g).toMatchObject({ yaw: 1, pitch: 0 });
});

it("leaves a soldier who plays himself to himself", () => {
  const soldier = { yaw: 1.05, pitch: 0.02 };
  expect(gunLook(fieldGun(), { yaw: 1.4, pitch: 0 }, soldier, true)).toEqual(soldier);
  expect(gunLook(gun(), { yaw: 1.4, pitch: 0 }, soldier, true)).toEqual(soldier);
});

it("lays the gun with the mouse for a frame, and gives it back as the battle left it", () => {
  const mortar = gun({ mortar: { range: 60, bloom: 0 } });
  const back = layForDrawing(mortar, 1.2, 0.1, new FieldGunLay(), 0);
  expect(mortar.yaw).toBeCloseTo(1.2, 10);
  back();
  expect(mortar).toMatchObject({ yaw: 1, pitch: 0 });
});
