import { expect, it } from "vitest";
import { BattleFxCore, battleFxLimits, blastMarkRules, earthTint } from "./battle-fx";
import { FxQuads } from "./engine/render/fx-quads";
import { blastFaces, nearestFace } from "./impact-surface";
import { industrialMap, type Box } from "./map";
import { runtimeMap } from "./destruction";

const core = (quality = "high") => new BattleFxCore(() => 0, { quality, night: false, earth: earthTint("chalk") });
const write = (c: BattleFxCore) => {
  const fire = new FxQuads(10),
    smoke = new FxQuads(battleFxLimits.smoke + 300 + battleFxLimits.holes * 2 + battleFxLimits.marks * 2);
  fire.begin([0, 2, 30], [1, 0, 0], [0, 1, 0]);
  smoke.begin([0, 2, 30], [1, 0, 0], [0, 1, 0]);
  c.write(fire, smoke, { x: 0, y: 2, z: 30 });
  return smoke.end();
};

it("keeps marks for the whole match and reuses the oldest past the cap (64 on Low)", () => {
  const c = core();
  for (let i = 0; i < battleFxLimits.marks + 10; i++) c.mark({ x: i, y: 1, z: 0 }, { x: 0, y: 0, z: -1 }, "splash", 1, i);
  expect(c.marks.length).toBe(battleFxLimits.marks);
  // The first ten were replaced by the newest.
  expect(c.marks.some((m) => Math.round(m.x) === 0)).toBe(false);
  expect(c.marks.some((m) => Math.round(m.x) === battleFxLimits.marks + 9)).toBe(true);
  for (let t = 0; t < 600; t++) c.advance(0.1, { x: 0, z: 0 });
  expect(write(c)).toBe(battleFxLimits.marks * 2);
  const low = core("low");
  for (let i = 0; i < 100; i++) low.mark({ x: i, y: 1, z: 0 }, { x: 0, y: 1, z: 0 }, "char", 1, i);
  expect(low.marks.length).toBe(battleFxLimits.lowMarks);
});

it("lies flat on its face, splash taller than wide and tinted with the map's earth", () => {
  const c = core();
  c.mark({ x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: -1 }, "splash", 2, 3, c.options.earth);
  c.mark({ x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }, "scorch", 2, 4);
  const [splash, scorch] = c.marks;
  // Off the face by a centimetre and a half, in its plane.
  expect(splash.z).toBeCloseTo(-0.015);
  expect(splash.az).toBeCloseTo(0);
  expect(splash.bz).toBeCloseTo(0);
  expect(Math.hypot(splash.bx, splash.by)).toBeGreaterThan(Math.hypot(splash.ax, splash.ay) * 1.2);
  expect(scorch.ay).toBeCloseTo(0);
  expect(scorch.by).toBeCloseTo(0);
  // Chalk splash is pale; scorch is near black.
  expect(splash.r).toBeGreaterThan(0.5);
  expect(scorch.r).toBeLessThan(0.06);
  // A wall coming down takes its marks with it.
  c.clearHoles({ x: 0, y: 0, z: 0 }, 1);
  expect(write(c)).toBe(0);
});

it("finds the wall faces a blast faces, nearest first, on the face and at blast height", () => {
  const map = runtimeMap(industrialMap);
  // The building at (-23, 21), 16 x 10: its south face is at z = 16.
  const faces = blastFaces(map, { x: -20, y: 0.1, z: 13.5 }, blastMarkRules.reach.field);
  expect(faces.length).toBeGreaterThan(0);
  expect(faces[0].on.z).toBeCloseTo(16);
  expect(faces[0].normal).toEqual({ x: 0, y: 0, z: -1 });
  expect(faces[0].distance).toBeCloseTo(2.5);
  expect(faces[0].on.y).toBeCloseTo(0.6);
  // Out of a grenade's reach.
  expect(blastFaces(map, { x: -20, y: 0.1, z: 13.5 }, blastMarkRules.reach.grenade)).toEqual([]);
  // Soft cover takes no marks.
  const wire: Box = { x: 0, z: 0, w: 4, d: 1, h: 1, kind: "wire" };
  expect(blastFaces({ ...map, boxes: [wire] }, { x: 0, y: 0.1, z: -2 }, 4)).toEqual([]);
});

it("puts a flame's char on the face of the wall it struck", () => {
  const box: Box = { x: 0, z: 0, w: 4, d: 1, h: 2, kind: "masonry" };
  const face = nearestFace(box, { x: 1, y: 1, z: -0.48 }, 0.3);
  expect(face.normal).toEqual({ x: 0, y: 0, z: -1 });
  expect(face.on).toEqual({ x: 1, y: 1, z: -0.5 });
  expect(nearestFace(box, { x: 1.95, y: 1, z: -0.48 }, 0.3).on.x).toBeCloseTo(1.7);
});
