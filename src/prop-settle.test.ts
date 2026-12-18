import { expect, it } from "vitest";
import { artilleryExplosionProfile, deformExplosion, footingVerdict, runtimeMap } from "./destruction";
import { groundHeight, type Box, type MapDefinition } from "./map";
import { springOffensiveMap } from "./spring-offensive-map";
import { PropFollow } from "./prop-follow";
import {
  footSamples,
  groupProps,
  placeSettled,
  propFooting,
  settleProp,
  settleRules,
  type Footing,
  type Ground,
  type Settle,
} from "./prop-settle";
import { paradosBags, scalingLadders, trenchProps } from "./trench-dressing";

const crate = { x: 0, y: 0, z: 0, w: 0.6, h: 0.4, d: 0.6, color: "#6a5b3a" };
const flat: Ground = () => 0;

it("leaves a prop where it is until the ground under it changes", () => {
  const f = propFooting({ boxes: [crate] }, flat);
  expect(settleProp(f, flat)).toEqual({ kind: "still" });
  expect(settleProp(f, () => -0.01)).toEqual({ kind: "still" });
});

it("lowers a prop onto ground that fell evenly and tilts it with a slope", () => {
  const f = propFooting({ boxes: [crate] }, flat);
  const sunk = settleProp(f, () => -0.4);
  expect(sunk.kind).toBe("moved");
  if (sunk.kind === "moved") {
    expect(sunk.dy).toBeCloseTo(-0.4);
    expect(sunk.gx).toBeCloseTo(0);
  }
  // Ground falling away 0.3 m per metre toward +x: the crate leans that way.
  const slope = settleProp(f, (x) => -0.3 * (x + 0.3));
  expect(slope.kind).toBe("moved");
  if (slope.kind !== "moved") return;
  expect(slope.gx).toBeCloseTo(-0.3);
  const from = { positions: new Float32Array([0.3, 0, 0, 0, 1, 0]), normals: new Float32Array([0, 1, 0, 0, 1, 0]) };
  const to = { positions: new Float32Array(6), normals: new Float32Array(6) };
  placeSettled(slope, from, to, 0, 2);
  // The up axis turns to the ground's normal, (0.3, 1, 0) normalised.
  expect(to.normals[0] / to.normals[1]).toBeCloseTo(0.3);
  // The foot corner on the +x side ends up on the lowered ground (within the plane fit).
  expect(to.positions[1]).toBeCloseTo(-0.18, 1);
});

it("takes a prop away when the ground is torn out from under it, buried, or too steep", () => {
  const f = propFooting({ boxes: [crate] }, flat);
  expect(settleProp(f, () => -1.5).kind).toBe("gone");
  expect(settleProp(f, () => 0.8).kind).toBe("gone");
  // One side dropped a metre, the other not at all.
  expect(settleProp(f, (x) => (x > 0.1 ? -1 : 0)).kind).toBe("gone");
  expect(settleProp(f, (x) => -1.2 * (x + 0.3)).kind).toBe("gone");
});

it("drops a leaning prop when the wall it leans on is blown away", () => {
  // A ladder leaning toward -x from its foot onto a 2 m bank at x < -0.9.
  const bank: Ground = (x) => (x < -0.9 ? 2 : 0);
  const rail = { x: 0, y: 0, z: 0, w: 0.06, h: 2.4, d: 0.06, lean: Math.atan2(1, 2), color: "#55432b" };
  const f = propFooting({ boxes: [rail] }, bank);
  expect(f.rests).toHaveLength(1);
  expect(settleProp(f, bank)).toEqual({ kind: "still" });
  expect(settleProp(f, (x) => (x < -0.9 ? 0.6 : 0)).kind).toBe("gone");
});

it("keeps built-in pieces fixed until the ground at their foot is blown out", () => {
  const f = propFooting({ boxes: [crate], fixed: true }, flat);
  expect(settleProp(f, () => -0.4)).toEqual({ kind: "still" });
  expect(settleProp(f, () => -0.9)).toEqual({ kind: "gone" });
});

it("groups consecutive boxes sharing a prop number", () => {
  const items = groupProps([{ ...crate, prop: 1 }, { ...crate, prop: 1 }, { ...crate }, { ...crate, prop: 2 }, { ...crate, prop: 1 }]);
  expect(items.map((i) => i.boxes.length)).toEqual([2, 1, 1, 1]);
});

// Shell a front stretch of a real map and measure how far the trench
// dressing stands off the ground left under it.
function shelled(map: MapDefinition, count: number) {
  const ladders = scalingLadders(map).filter((b) => b.h > 1);
  for (let i = 0; i < count; i++) {
    const l = ladders[(i * 7) % ladders.length],
      x = l.x + ((i % 3) - 1) * 1.6,
      z = l.z + ((i % 5) - 2) * 1.2;
    deformExplosion(map, { x, y: groundHeight(x, z, map) + 0.1, z }, artilleryExplosionProfile, () => 1);
  }
}
// How far a prop's foot centre stands over the ground once settled as `s`
// (beyond where it stood over the ground when placed).
function centreGap(f: Footing, s: Settle, ground: Ground) {
  if (s.kind === "gone") return 0;
  const [c] = footSamples(f);
  return (s.kind === "moved" ? s.dy : 0) - (ground(c.x, c.z) - f.ref[0]);
}

it("leaves no ladder, periscope, crate or bag hanging over a crater on Spring Offensive", () => {
  const map = runtimeMap(springOffensiveMap);
  const ground: Ground = (x, z) => groundHeight(x, z, map);
  const items = [...groupProps(paradosBags(map)), ...groupProps(trenchProps(map).boxes), ...groupProps(scalingLadders(map))];
  const footings = items.map((item) => propFooting(item, ground));
  shelled(map, 60);
  const unsettled = footings.filter((f) => centreGap(f, { kind: "still" }, ground) > 0.3).length;
  const settled = footings.map((f) => ({ f, s: settleProp(f, ground) }));
  const floating = settled.filter(({ f, s }) => centreGap(f, s, ground) > settleRules.tear);
  // Before this change, props stood where they were put: a few dozen floated.
  expect(unsettled).toBeGreaterThan(25);
  expect(floating).toHaveLength(0);
  expect(settled.filter(({ s }) => s.kind === "gone").length).toBeGreaterThan(10);
  expect(settled.filter(({ s }) => s.kind === "moved").length).toBeGreaterThan(10);
});

it("re-settles only the chunks a crater touched", () => {
  const map = runtimeMap(springOffensiveMap);
  const ground: Ground = (x, z) => groundHeight(x, z, map);
  const follow = new PropFollow(groupProps(scalingLadders(map)), ground, 8);
  expect(follow.chunks.length).toBeGreaterThan(2);
  const ladder = scalingLadders(map).find((b) => b.h > 1)!;
  const change = deformExplosion(
    map,
    { x: ladder.x + 0.5, y: groundHeight(ladder.x, ladder.z, map) + 0.1, z: ladder.z },
    artilleryExplosionProfile,
    () => 1,
  )!;
  follow.invalidate(change.patches);
  const touched = follow.settle(ground);
  expect(touched).toHaveLength(1);
  expect(follow.stats().gone).toBeGreaterThan(0);
  // The same patches again: nothing new to move.
  follow.invalidate(change.patches);
  expect(follow.settle(ground)).toHaveLength(0);
});

it("settles sandbag cover onto a crater beside it, and drops it when the hole takes its middle", () => {
  const map = runtimeMap(springOffensiveMap);
  // Open level ground: no trench or bank within 6 m.
  let spot = { x: 0, z: 0 };
  search: for (let x = -60; x < 60; x += 4)
    for (let z = -60; z < 60; z += 4) {
      const y = groundHeight(x, z, map);
      if ([-6, -3, 0, 3, 6].every((dx) => [-6, -3, 0, 3, 6].every((dz) => Math.abs(groundHeight(x + dx, z + dz, map) - y) < 0.05))) {
        spot = { x, z };
        break search;
      }
    }
  const y = groundHeight(spot.x, spot.z, map);
  const bag: Box = { id: "test-bag", kind: "sandbag", ...spot, w: 2, d: 0.7, h: 0.85, baseY: y };
  expect(footingVerdict(map, bag, 0.3)).toBe("stands");
  // Raised on something when placed: never ours to settle.
  expect(footingVerdict(map, { ...bag, baseY: y + 1 }, 0.3)).toBe("stands");
  // A crater off one end lowers the ground under part of it: it settles lower, or goes.
  deformExplosion(map, { x: spot.x + 1.6, y: y + 0.1, z: spot.z }, artilleryExplosionProfile, () => 1);
  const beside = footingVerdict(map, bag, 0.3);
  expect(beside === "gone" || (typeof beside === "number" && beside < y)).toBe(true);
  // A shell on its middle: gone.
  deformExplosion(map, { x: spot.x, y: y + 0.1, z: spot.z }, artilleryExplosionProfile, () => 1);
  expect(footingVerdict(map, bag, 0.3)).toBe("gone");
});
