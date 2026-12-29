import { expect, it } from "vitest";
import { battlefields } from "./battlefields";
import { runtimeMap } from "./destruction";
import { groundHeight } from "./map";
import { craterPonds } from "./no-mans-land";
import { springOffensiveMap } from "./spring-offensive-map";
import { trenchMap } from "./ypres-map";
import { villageMap } from "./village-map";
import { boxMaterial, groundMaterial, impactDebris, impactStyles, impactSurface, struckBox } from "./impact-surface";

it("gives every battlefield its own ground", () => {
  expect(groundMaterial(springOffensiveMap)).toBe("chalk");
  expect(groundMaterial({ id: "gallipoli" })).toBe("sand");
  expect(groundMaterial(trenchMap)).toBe("mud");
  expect(groundMaterial({ id: "verdun" })).toBe("earth");
  for (const map of battlefields) expect(impactStyles[groundMaterial(map)]).toBeDefined();
});

it("finds the box a strike lands on and names its material", () => {
  const map = runtimeMap(villageMap);
  const wall = map.boxes.find((b) => b.kind === "masonry" && b.architecture?.part === "wall" && b.h > 2)!;
  const face = { x: wall.x + wall.w / 2 + 0.01, y: (wall.baseY ?? 0) + wall.h / 2, z: wall.z };
  expect(struckBox(map, face)).toBeTruthy();
  expect(["stone", "brick", "wood"]).toContain(impactSurface(map, face));
  const bag = map.boxes.find((b) => b.kind === "sandbag")!;
  expect(impactSurface(map, { x: bag.x, y: (bag.baseY ?? 0) + bag.h, z: bag.z })).toBe("sandbag");
});

it("knows Picardy brick from Verdun stone, and the quarry's chalk", () => {
  const box = { kind: "masonry" as const, x: 0, z: 0, w: 1, d: 1, h: 1 };
  expect(boxMaterial(box, springOffensiveMap)).toBe("brick");
  expect(boxMaterial({ ...box, kind: "rubble", id: "so-quarry-chalk-0" }, springOffensiveMap)).toBe("chalk");
  expect(boxMaterial({ ...box, kind: "rubble", id: "so-quarry-spoil-0" }, springOffensiveMap)).toBe("chalk");
  expect(boxMaterial(box, { id: "verdun" })).toBe("stone");
  expect(boxMaterial({ ...box, kind: "bunker" }, { id: "zeppelin" })).toBe("metal");
});

it("splashes in standing water and thuds into open ground", () => {
  const map = runtimeMap(trenchMap);
  const pond = craterPonds(map)[0];
  expect(impactSurface(map, { x: pond.x, y: pond.y, z: pond.z })).toBe("water");
  const open = { x: 0, z: 60 };
  const y = groundHeight(open.x, open.z, map);
  if (!struckBox(map, { ...open, y })) expect(impactSurface(map, { ...open, y })).toBe("mud");
  expect(impactSurface(map, { ...open, y }, { tank: true })).toBe("metal");
  expect(impactSurface(map, { ...open, y }, { soldier: true })).toBe("cloth");
});

it("throws chips only from surfaces that have them", () => {
  expect(impactDebris("water")).toBeNull();
  expect(impactDebris("cloth")).toBeNull();
  expect(impactDebris("chalk")).toBe("chalk");
  expect(impactStyles.sand.chips).toBe(0);
});
