import { describe, expect, it } from "vitest";
import {
  aboveJob,
  aboveSights,
  markerRoom,
  sightsRoom,
  activeObjective,
  bearingTo,
  clearOfOthers,
  edgePoint,
  objectiveOrder,
  objectiveVerb,
  offScreen,
} from "./objective-markers";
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

describe("markers pinned to the edge in the same direction", () => {
  const inset = { top: 100, right: 50, bottom: 100, left: 50 };
  const apart = (bearings: number[]) => {
    const taken: { x: number; y: number }[] = [];
    return bearings.map((b) => clearOfOthers(edgePoint(b, 1000, 800, inset), taken, 1000, inset));
  };
  it("stand side by side instead of on each other", () => {
    for (const bearings of [
      [0, 0.02, -0.02],
      [Math.PI / 2, Math.PI / 2 + 0.05, Math.PI / 2 - 0.05],
    ]) {
      const at = apart(bearings);
      at.forEach((a, i) => at.slice(i + 1).forEach((b) => expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(72)));
    }
  });
  it("keep their place and their arrow when nothing is near", () => {
    const [a, b] = apart([0, Math.PI]);
    expect(a).toMatchObject({ x: 500, y: 100, angle: 0 });
    expect(b).toMatchObject({ y: 700, angle: Math.PI });
  });
});

describe("markers on a phone's screen", () => {
  const [w, h] = [852, 393];
  it("stand over a flag in view, on every size of screen", () => {
    for (const [wide, high] of [[w, h], [h, w], [667, 375], [360, 740], [1366, 657], [1920, 1080]]) // biome-ignore format: one line
      for (const touch of [false, true]) {
        const { seen, edge } = markerRoom(wide, high, touch);
        for (const room of [seen, edge]) {
          expect(wide - room.left - room.right, `${wide}x${high}`).toBeGreaterThan(150);
          expect(high - room.top - room.bottom, `${wide}x${high}`).toBeGreaterThan(60);
        }
        expect(offScreen({ x: wide * 0.55, y: high * 0.45, z: 30 }, wide, high, seen), `${wide}x${high}`).toBe(false);
      }
  });
  it("are pinned clear of the buttons round the right thumb", () => {
    expect(edgePoint(Math.PI / 2, w, h, markerRoom(w, h, true).edge).x).toBeLessThan(w - 320);
  });
  it("lift the flag he is sent to over the sights when he looks straight at it", () => {
    const at = aboveSights({ x: w / 2, y: h / 2 - 4, z: 200 }, w, h);
    expect(at.y).toBeLessThan(h / 2 - 45);
    expect(at.x).toBe(w / 2);
    // It comes down again to its own place as he turns away, without a jump.
    const room = sightsRoom(w, h);
    let before = at.y;
    for (let x = 0; x <= room.x; x += 1) {
      const { y } = aboveSights({ x: w / 2 + x, y: h / 2 - 4, z: 200 }, w, h);
      expect(y - before).toBeLessThan(10);
      before = y;
    }
    expect(aboveSights({ x: w / 2 + room.x, y: h / 2 - 4, z: 1 }, w, h).y).toBe(h / 2 - 4);
    // One well over the sights already stays.
    expect(aboveSights({ x: w / 2, y: 20, z: 1 }, w, h).y).toBe(20);
  });
  it("lift a flag clear of the mark of its job, and only then", () => {
    const job = { x: 200, y: 300 };
    expect(aboveJob({ x: 210, y: 280 }, job, 80)).toEqual({ x: 210, y: 238 });
    // Already over it, far to one side of it, or well below it.
    for (const at of [
      { x: 210, y: 200 },
      { x: 320, y: 280 },
      { x: 210, y: 340 },
    ])
      expect(aboveJob(at, job, 80)).toEqual(at);
  });
});
