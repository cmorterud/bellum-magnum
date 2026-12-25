import { expect, it } from "vitest";
import { duckboards } from "./duckboards";
import { gallipoliMap } from "./gallipoli-map";
import { runtimeMap } from "./destruction";
import { groundHeight, hillHeight, type Box, type MapDefinition } from "./map";
import { groundWire, isGroundWire, wireSegmentGeometry } from "./no-mans-land";
import { lowestUnder, seatCover, seatRules, standsOnGround } from "./seat-cover";
import { springOffensiveMap } from "./spring-offensive-map";
import { trenchMap } from "./trench-map";
import { verdunMap } from "./verdun-map";
import { villageMap } from "./village-map";

// A playtester found props, walls and wire floating on these five maps (2026-12-25).
const maps = { springOffensiveMap, verdunMap, trenchMap, gallipoliMap, villageMap };
const top = (b: Box) => (b.baseY ?? 0) + b.h;

it.each(["springOffensiveMap", "verdunMap", "gallipoliMap"] as const)("leaves no end of the cover on %s in the air", (name) => {
  const map = maps[name],
    hanging = map.boxes.filter((b) => !b.farmProp && standsOnGround(map, b) && (b.baseY ?? 0) > lowestUnder(map, b) + 0.05);
  expect(hanging.map((b) => b.id)).toEqual([]);
});

it.each(Object.keys(maps) as (keyof typeof maps)[])("rests every roof and beam on %s on what carries it", (name) => {
  const map: MapDefinition = maps[name],
    byId = new Map(map.boxes.map((b) => [b.id, b]));
  const floating = map.boxes.filter((b) => {
    const under = (b.supports ?? []).flatMap((id) => byId.get(id) ?? []);
    return !b.architecture && under.length > 0 && under.every((s) => (b.baseY ?? 0) > top(s) + 0.1);
  });
  expect(floating.map((b) => b.id)).toEqual([]);
});

it("builds cover down to a slope without lowering its top, and sinks stores a little", () => {
  const map = { ...springOffensiveMap, boxes: [] as Box[] },
    { x, z } = springOffensiveMap.boxes.find((b) => b.id === "so-keep-bags-0")!;
  const base = groundHeight(x, z, map) - seatRules.sunk,
    bags: Box = { id: "bags", kind: "sandbag", x, z, w: 0.8, d: 2.6, h: 0.75, baseY: base },
    crate: Box = { ...bags, id: "crate", kind: "wood", farmProp: "crate" },
    roof: Box = { ...bags, id: "roof", kind: "concrete", baseY: base + 1, supports: ["bags"] };
  map.boxes.push(bags, crate, roof);
  seatCover(map);
  expect(bags.baseY).toBeLessThan(base - 0.3);
  expect(top(bags)).toBeCloseTo(base + 0.75);
  expect(crate.h).toBe(0.75);
  expect(crate.baseY).toBeCloseTo(base - seatRules.sink);
  expect(roof.baseY).toBeCloseTo(top(bags));
});

it("lines the trenches at the foot of their banks where the ground climbs or falls", () => {
  for (const source of [verdunMap, gallipoliMap]) {
    const map = runtimeMap(source),
      lining = Object.values(map.destruction!.objects).filter((o) => o.lining);
    expect(lining.length).toBeGreaterThan(50);
    for (const { original: b } of lining) expect(Math.abs((b.baseY ?? 0) - hillHeight(b.x, b.z, map))).toBeLessThan(0.5);
    // Both have trench floors well off the level the boards used to be laid at.
    expect(duckboards(map).some((p) => Math.abs(hillHeight(p.x, p.z, map)) > 1)).toBe(true);
  }
});

it("draws a redoubt's fence on the ground, and on the crater once it is shelled", () => {
  const fences = springOffensiveMap.boxes.filter((b) => isGroundWire(b, springOffensiveMap));
  expect(fences).toHaveLength(6);
  const wire = groundWire(springOffensiveMap);
  expect(wire).toHaveLength(springOffensiveMap.wireBelts!.length + 6);
  for (const s of wire.slice(-6)) {
    const { boxes, lines } = wireSegmentGeometry(springOffensiveMap, s, 0, false);
    for (const p of boxes) expect(p.y).toBeLessThan(groundHeight(p.x, p.z, springOffensiveMap));
    for (let i = 0; i < lines.length; i += 3)
      expect(lines[i + 1] - groundHeight(lines[i], lines[i + 2], springOffensiveMap)).toBeLessThan(0.75);
  }
});
