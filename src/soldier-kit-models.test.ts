import { readFileSync } from "node:fs";
import { beforeAll, expect, it, vi } from "vitest";
import { blenderShape, isKitPiece, kitCame, soldierClothes } from "./blender-soldier";
import { characterGeometry } from "./character-geometry";
import { classKitLook } from "./class-kit-look";
import { earnedKitParts } from "./personal-kit";
import { soldierClassIds, type SoldierClass } from "./soldier-classes";
import { factionKit, kitFactions, wearsHat, type Era, type KitFaction, type KitPart } from "./soldier-kit";
import { helmetCovered, modelledKit, type WornPart } from "./soldier-kit-models";

const wear = (faction: KitFaction, cls: SoldierClass, look = 0, era?: Era, earned: string[] = []): KitPart[] => {
  const hat = wearsHat(faction, era);
  return [
    ...factionKit(faction, "#666", "#777", look, era),
    ...classKitLook(cls, faction, hat),
    ...earnedKitParts(faction, cls, hat, earned),
  ];
};
const everybody = kitFactions.flatMap((faction) =>
  soldierClassIds.flatMap((cls) =>
    [0, 1, 2, 3].flatMap((look) =>
      (faction === "british" || faction === "german" ? ([undefined, 1914] as const) : [undefined]).map((era) => ({
        faction,
        cls,
        look,
        era,
      })),
    ),
  ),
);

const file = (url: string | URL | Request) => /soldier_\w+/.exec(String(url))![0];
beforeAll(() => {
  vi.stubGlobal("location", { search: "?blender" });
  vi.stubGlobal("fetch", async (url: string) => new Response(readFileSync(`public/models/${file(url)}.glb`)));
});

const triangles = (parts: readonly WornPart[], detail: "near" | "far") =>
  parts
    .filter((p) => detail === "near" || !p.small)
    .reduce((n, p) => {
      const sides = detail === "far" ? 6 : Math.max(...p.size) < 0.13 ? 8 : 16,
        mesh = isKitPiece(p.shape) ? blenderShape(p.shape, detail)! : characterGeometry(p.shape, sides);
      return n + mesh.indices.length / 3;
    }, 0);

it("has a model for everything it names, on every army and class", async () => {
  await soldierClothes();
  expect(kitCame()).toBe(true);
  for (const { faction, cls, look, era } of everybody) {
    const worn = modelledKit(wear(faction, cls, look, era), faction);
    expect(worn.some((p) => isKitPiece(p.shape))).toBe(true);
    for (const p of worn)
      if (isKitPiece(p.shape)) for (const d of ["near", "far"] as const) expect(blenderShape(p.shape, d), p.shape).toBeDefined();
  }
});

it("costs no more to draw than the kit made in code", () => {
  for (const { faction, cls, look, era } of everybody) {
    const parts = wear(faction, cls, look, era),
      worn = modelledKit(parts, faction);
    for (const d of ["near", "far"] as const)
      expect(triangles(worn, d), `${faction} ${cls} ${era ?? ""} ${d}`).toBeLessThanOrEqual(triangles(parts, d));
  }
});

it("adds no colour to what hangs on the hips, where each is a draw of its own", () => {
  const tints = (parts: readonly WornPart[]) => new Set(parts.filter((p) => p.parent === "hips").map((p) => p.tint));
  for (const { faction, cls, look, era } of everybody) {
    const parts = wear(faction, cls, look, era),
      before = tints(parts);
    for (const tint of tints(modelledKit(parts, faction))) expect(before.has(tint)).toBe(true);
  }
});

it("gives back what the code makes when the models could not be had", async () => {
  vi.resetModules();
  const without = await import("./soldier-kit-models"),
    parts = wear("british", "medic");
  expect(without.modelledKit(parts, "british")).toBe(parts);
  expect(without.helmetCovered(parts)).toBe(false);
});

it("puts one shell on a covered helmet, in the cover's colour", () => {
  for (const faction of ["british", "german", "french"] as const) {
    const parts = wear(faction, "medic", 0, undefined, ["sandbag-cover"]),
      covers = modelledKit(parts, faction).filter((p) => / cover$/.test(p.name));
    expect(helmetCovered(parts)).toBe(true);
    expect(covers.map((p) => p.name)).toEqual(["white helmet cover"]);
  }
  expect(helmetCovered(wear("british", "rifleman"))).toBe(false);
});

it("lays the paint of an earned helmet on its steel, and none on the medic's white one", () => {
  const paint = (cls: SoldierClass) =>
    modelledKit(wear("german", cls, 0, undefined, ["painted-helmet"]), "german").filter((p) => p.name.startsWith("helmet paint patch"));
  expect(paint("rifleman").map((p) => p.tint)).toEqual(["#8a7440", "#6e4a2e"]);
  expect(paint("medic")).toEqual([]);
});

it("whitens the band of the medic's hat, whichever he wears", () => {
  for (const [faction, era, band] of [
    ["british", 1914, "cap band"],
    ["german", 1914, "white hat band"],
    ["ottoman", undefined, "white hat band"],
  ] as const) {
    const white = modelledKit(wear(faction, "medic", 0, era), faction).filter((p) => p.tint === "#e8e4d8" && p.at[1] > 0.6);
    expect(white.map((p) => p.name)).toEqual([band]);
  }
  for (const look of [0, 1, 2, 3]) {
    const worn = modelledKit(wear("anzac", "medic", look), "anzac");
    expect(worn.find((p) => p.name === "hat puggaree")!.tint).toBe("#e8e4d8");
    expect(worn.some((p) => p.name === "white hat band" || p.name === "hat flash")).toBe(false);
  }
});

it("keeps what stands on his back behind his head, and out of its shrinking", () => {
  const worn = modelledKit([...wear("british", "medic"), ...wear("british", "sapper")], "british").filter((p) =>
    /^(stretcher|entrenching)/.test(p.name),
  );
  expect(worn.length).toBeGreaterThan(3);
  for (const p of worn) expect(p.at[1]).toBeLessThanOrEqual(0.55);
});
