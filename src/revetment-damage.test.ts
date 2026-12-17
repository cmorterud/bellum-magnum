import { expect, it } from "vitest";
import { brokenDuckboard, damagedRevetment, panelSeed, wreckedRevetment, type RevetmentPanel } from "./revetment-damage";

const panel = (over: Partial<RevetmentPanel> = {}): RevetmentPanel => ({
  x: -30,
  z: -60,
  w: 0.12,
  d: 1,
  h: 0.45,
  base: 0,
  floorSide: 1,
  style: "timber",
  seed: panelSeed("lining-0-4"),
  floor: 0,
  ...over,
});

it("leans a damaged lining out over the trench floor, never into the bank", () => {
  for (const floorSide of [1, -1] as const)
    for (const style of ["timber", "wicker", "corrugated"] as const) {
      const pieces = damagedRevetment(panel({ floorSide, style }));
      const boards = pieces.filter((p) => p.name === "wood" || p.name.endsWith("revetment"));
      expect(boards.length).toBeGreaterThan(0);
      for (const b of boards) {
        // Top tips toward the floor: rotation about z is opposite to the side.
        expect(Math.sign(b.rz) === -floorSide || b.rz === 0).toBe(true);
        expect((b.x - -30) * floorSide).toBeGreaterThanOrEqual(-1e-9);
        expect(b.y).toBeGreaterThan(0);
        expect(b.y).toBeLessThan(0.5);
      }
      // Litter lies on the floor side, at floor height.
      for (const p of pieces.filter((q) => q.name === "splinter" || q.name === "slumped earth")) {
        expect((p.x - -30) * floorSide).toBeGreaterThan(0);
        expect(p.y).toBeLessThan(0.1);
      }
    }
});

it("knocks the top courses off a sandbag wall and spills sand at its foot", () => {
  const pieces = damagedRevetment(panel({ style: "sandbag", h: 1.2 }));
  const bags = pieces.filter((p) => p.name === "sandbag");
  expect(Math.max(...bags.map((b) => b.y))).toBeLessThan(1.2 * 0.6);
  expect(pieces.some((p) => p.name === "spilled sand")).toBe(true);
  expect(pieces.filter((p) => p.name === "burst sandbag").length).toBe(2);
});

it("leaves a blown-out panel's wreckage on the floor, and is the same every time", () => {
  for (const style of ["timber", "sandbag"] as const) {
    const pieces = wreckedRevetment(panel({ style, floor: -1.5 }));
    expect(pieces.length).toBeGreaterThan(1);
    for (const p of pieces) expect(p.y).toBeLessThan(-1.3);
    expect(wreckedRevetment(panel({ style, floor: -1.5 }))).toEqual(pieces);
  }
  expect(damagedRevetment(panel({ seed: panelSeed("lining-1-2") }))).not.toEqual(damagedRevetment(panel()));
});

it("lays a broken duckboard's halves on the cratered ground", () => {
  const bowl = (x: number, z: number) => -0.4 + 0.1 * Math.hypot(x, z);
  const pieces = brokenDuckboard({ x: 0, z: 0 }, bowl);
  // Two halves of four planks, each missing one.
  expect(pieces.length).toBe(6);
  for (const p of pieces) expect(p.y).toBeCloseTo(bowl(p.x, p.z) + 0.03);
  // Pitched to follow the bowl: the half nearer its centre tilts the other way.
  const a = pieces.filter((p) => p.z < 0),
    b = pieces.filter((p) => p.z > 0);
  expect(Math.sign(a[0].rx)).not.toBe(Math.sign(b[0].rx));
});
