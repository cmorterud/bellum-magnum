import { readFileSync } from "node:fs";
import { beforeAll, expect, it, vi } from "vitest";
import { blenderShape, soldierClothes } from "./blender-soldier";
import { characterGeometry, type CharacterShape } from "./character-geometry";

const shapes: CharacterShape[] = ["coat", "coatHem", "sleeve", "foresleeve", "breech", "trouser", "puttee", "ankleBoot"];
const file = (url: string) => /soldier_\w+/.exec(url)![0];
beforeAll(async () => {
  vi.stubGlobal("location", { search: "?blender" });
  vi.stubGlobal("fetch", async (url: string) => new Response(readFileSync(`public/models/${file(url)}.glb`)));
  await soldierClothes();
});
const triangles = (m: { indices: number[] }) => m.indices.length / 3;
// A man has two of everything but his tunic and its skirt.
const count = (shape: CharacterShape) => (shape.startsWith("coat") ? 1 : 2);

it("dresses a man for no more triangles than the shapes made in code", () => {
  for (const [detail, sides] of [
    ["near", 16],
    ["far", 6],
  ] as const) {
    const made = shapes.reduce((n, s) => n + count(s) * triangles(blenderShape(s, detail)!), 0),
      today = shapes.reduce((n, s) => n + count(s) * triangles(characterGeometry(s, sides)), 0);
    expect(made).toBeLessThanOrEqual(today);
  }
});

it.each(shapes)("keeps %s where the joints expect it, turned outward", (shape) => {
  for (const detail of ["near", "far"] as const) {
    const m = blenderShape(shape, detail)!;
    for (const axis of [0, 1, 2]) {
      const along = m.positions.filter((_, i) => i % 3 === axis);
      // The box may be left a little, for a skirt that flares and cloth that hangs over.
      expect(Math.min(...along)).toBeGreaterThan(-0.8);
      expect(Math.max(...along)).toBeLessThan(0.8);
    }
    const ys = m.positions.filter((_, i) => i % 3 === 1);
    expect(Math.min(...ys)).toBeLessThan(-0.4);
    expect(Math.max(...ys)).toBeGreaterThan(0.4);
    // The volume its faces enclose is positive only if they face out.
    let volume = 0;
    for (let i = 0; i < m.indices.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => m.positions.slice(m.indices[i + k] * 3, m.indices[i + k] * 3 + 3));
      volume += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
    }
    expect(volume / 6).toBeGreaterThan(0.1);
    expect(m.uvs.every((v) => v >= 0 && v <= 1)).toBe(true);
  }
});

it("leaves shapes nobody made in Blender to the code", () => {
  expect(blenderShape("kabalak", "near")).toBeUndefined();
});

/** The module afresh, its files on their way until `arrive` is called. */
const underway = async () => {
  vi.resetModules();
  vi.useFakeTimers();
  const send: (() => void)[] = [];
  vi.stubGlobal(
    "fetch",
    (url: string) => new Promise<Response>((done) => send.push(() => done(new Response(readFileSync(`public/models/${file(url)}.glb`))))),
  );
  const soldier = await import("./blender-soldier");
  const waited = soldier.soldierClothes();
  await vi.advanceTimersByTimeAsync(5000);
  await waited;
  vi.useRealTimers();
  const arrive = async () => {
    for (const f of send) f();
    const { modelHere } = await import("./model-files");
    await vi.waitFor(() => expect(modelHere("soldier_parts") && modelHere("soldier_kit")).toBeDefined());
  };
  return { soldier, arrive };
};

it("dresses everybody alike: clothes that come after the first soldier are left for the next visit", async () => {
  const { soldier, arrive } = await underway();
  expect(soldier.blenderShape("coat", "near")).toBeUndefined();
  await arrive();
  expect(soldier.blenderShape("coat", "near")).toBeUndefined();
  expect(soldier.kitCame()).toBe(false);
});

it("takes clothes that were slow, if no soldier has been made yet", async () => {
  const { soldier, arrive } = await underway();
  await arrive();
  expect(soldier.blenderShape("coat", "near")).toBeDefined();
  expect(soldier.kitCame()).toBe(true);
});
