import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { readGlb } from "./glb-read";

// What a model made in Blender (art/) may cost: triangles drawn, and kilobytes
// to download as the site sends it. A visitor fetches a model only when he meets it.
const limits = {
  /** In the player's own hands: seen from a hand's breadth, one at a time. */
  held: { triangles: 14_000, kilobytes: 80 },
  /** Tanks, cars, field guns and their wrecks: a few in a battle. */
  vehicle: { triangles: 14_000, kilobytes: 110 },
  /** Scenery: many in a view. */
  prop: { triangles: 1_500, kilobytes: 12 },
  /** A box of pieces that many kinds of scenery are put together from: what one of those draws is its own test's matter. */
  pieces: { triangles: 5_000, kilobytes: 24 },
  /** All a soldier's clothes, near and far. src/blender-soldier.test.ts holds what one man may draw. */
  clothes: { triangles: 3_000, kilobytes: 40 },
};
const models: Record<string, keyof typeof limits> = {
  smle: "held",
  mark_iv_wreck: "vehicle",
  hands: "held",
  soldier_parts: "clothes",
  sandbags: "prop",
  trench: "pieces",
  props: "pieces",
  trees: "pieces",
};
// The friend's church was not packed by art/pack.py.
const others = ["church.glb"];

it("lists every model file", () => {
  const files = readdirSync("public/models").filter((f) => f.endsWith(".glb") && !others.includes(f));
  expect(files.sort()).toEqual(
    Object.keys(models)
      .map((m) => `${m}.glb`)
      .sort(),
  );
});

it.each(Object.entries(models))("keeps %s within what a %s model may cost", async (name, kind) => {
  const file = readFileSync(`public/models/${name}.glb`),
    parts = await readGlb(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
  const triangles = parts.reduce((n, p) => n + p.indices.length / 3, 0);
  expect(triangles).toBeLessThanOrEqual(limits[kind].triangles);
  expect(file.length / 1024).toBeLessThanOrEqual(limits[kind].kilobytes);
});
