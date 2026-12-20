import { describe, expect, it } from "vitest";
import { activeObjective, bearingTo, edgePoint, objectiveOrder, objectiveVerb, offScreen } from "./objective-markers";
import type { OffensiveState } from "./offensive";
import type { Sector, Team } from "./sim-types";

const sector = (id: string, owner: Team | null): Sector => ({ id, x: 0, z: 0, owner, control: 0, contested: false }) as Sector;
const match = (team: Team, offensive?: Partial<OffensiveState>) => {
  const sectors = [sector("A", "blue"), sector("B", "red"), sector("C", "red"), sector("D", "red")];
  return {
    sectors,
    localPlayer: { team },
    offensive:
      offensive && ({ attacker: "blue", defender: "red", phase: 1, phases: [[0], [1, 2], [3]], held: [], ...offensive } as OffensiveState),
  } as never as Parameters<typeof objectiveVerb>[0];
};

describe("attack and defend objectives", () => {
  it("marks only the open phase's flags, and none outside the mode", () => {
    const g = match("blue", {});
    expect(g.sectors.map((s) => activeObjective(g, s))).toEqual([false, true, true, false]);
    const plain = match("blue");
    expect(plain.sectors.some((s) => activeObjective(plain, s))).toBe(false);
    expect(objectiveVerb(plain, plain.sectors[1])).toBeUndefined();
    expect(objectiveOrder(plain)).toBe("");
  });

  it("tells each side what to do at an open flag", () => {
    const attacking = match("blue", {}),
      defending = match("red", {});
    attacking.sectors[2].owner = "blue";
    defending.sectors[2].owner = "blue";
    expect(objectiveVerb(attacking, attacking.sectors[1])).toBe("ATTACK");
    expect(objectiveVerb(attacking, attacking.sectors[2])).toBe("HOLD");
    expect(objectiveVerb(defending, defending.sectors[1])).toBe("DEFEND");
    expect(objectiveVerb(defending, defending.sectors[2])).toBe("RETAKE");
    expect(objectiveVerb(attacking, attacking.sectors[3])).toBeUndefined();
    expect(objectiveOrder(attacking)).toBe("ATTACK B · C");
    expect(objectiveOrder(defending)).toBe("DEFEND B · C");
  });

  it("names nothing once every phase has fallen", () => {
    expect(objectiveOrder(match("blue", { phase: 3 }))).toBe("");
  });
});

describe("off-screen objective arrows", () => {
  const inset = { top: 100, right: 50, bottom: 100, left: 50 };
  it("measures bearings clockwise from straight ahead", () => {
    const north = { x: 0, z: -1 };
    expect(bearingTo({ x: 0, z: 0 }, north, { x: 0, z: -10 })).toBeCloseTo(0);
    expect(bearingTo({ x: 0, z: 0 }, north, { x: 10, z: 0 })).toBeCloseTo(Math.PI / 2);
    expect(bearingTo({ x: 0, z: 0 }, north, { x: -10, z: 0 })).toBeCloseTo(-Math.PI / 2);
    expect(Math.abs(bearingTo({ x: 0, z: 0 }, north, { x: 0, z: 10 }))).toBeCloseTo(Math.PI);
  });

  it("pins the marker to the matching edge of the inset box", () => {
    expect(edgePoint(0, 1000, 800, inset)).toMatchObject({ x: 500, y: 100 });
    expect(edgePoint(Math.PI / 2, 1000, 800, inset)).toMatchObject({ x: 950, y: 400 });
    expect(edgePoint(-Math.PI / 2, 1000, 800, inset)).toMatchObject({ x: 50, y: 400 });
    const behind = edgePoint(Math.PI, 1000, 800, inset);
    expect(behind.x).toBeCloseTo(500);
    expect(behind.y).toBeCloseTo(700);
  });

  it("knows when a projected marker is off the usable screen", () => {
    expect(offScreen({ x: 500, y: 400, z: 30 }, 1000, 800, inset)).toBe(false);
    expect(offScreen({ x: 500, y: 400, z: -30 }, 1000, 800, inset)).toBe(true);
    expect(offScreen({ x: 20, y: 400, z: 30 }, 1000, 800, inset)).toBe(true);
    expect(offScreen({ x: 500, y: 60, z: 30 }, 1000, 800, inset)).toBe(true);
  });
});
