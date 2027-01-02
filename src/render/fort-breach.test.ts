import type * as pc from "playcanvas";
import { describe, expect, it, vi } from "vitest";
import { breachable, breachHole, breachRamp, lidLies, turretPieces } from "../fort-breach";
import { fortLevels, fortVauxMap, type FortRoom } from "../fort-vaux-map";
import type { MomentState } from "../moment-plan";
import type { Renderer } from "../rendering";
import type { RenderScene } from "./scene";
import { breachViewOf, drawFortBreach, heapHeight, lidAt, vaultSheet } from "./fort-breach";
import { roofOpenings, roofSheet } from "./fort-top";

const plan = fortVauxMap.moment!,
  area = (s: { positions: number[]; indices: number[] }) => {
    let sum = 0;
    for (let i = 0; i < s.indices.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => s.indices[i + k] * 3).map((o) => [s.positions[o], s.positions[o + 2]]);
      sum += Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2;
    }
    return sum;
  };
const hole = (breachHole.x1 - breachHole.x0) * (breachHole.z1 - breachHole.z0);

describe("the turret of Fort Vaux, drawn", () => {
  it("parts the roof and the vault over the hole, and leaves nothing out", () => {
    const casemate = fortVauxMap.fort!.rooms.find((r) => r.id === "casemate") as FortRoom,
      whole = area(vaultSheet(casemate));
    expect(area(vaultSheet(casemate, [breachHole]))).toBeCloseTo(whole - hole, 3);
    expect(area(vaultSheet(casemate, [breachHole], true))).toBeCloseTo(hole, 3);
    expect(area(roofSheet(roofOpenings(fortVauxMap.fort!), breachHole))).toBeCloseTo(hole, 3);
  });
  it("parts the boxes the same way, so that the roof bears what it bore", () => {
    const box = { id: "fort-top-x", kind: "bunker" as const, x: 26, z: -4, w: 14, d: 10, h: 1.7, baseY: fortLevels.roof - 1.7 },
      parts = breachable([box], [breachHole]),
      sum = (bs: typeof parts) => bs.reduce((n, b) => n + b.w * b.d, 0);
    expect(sum(parts)).toBeCloseTo(box.w * box.d);
    expect(sum(parts.filter((b) => b.id!.startsWith(turretPieces)))).toBeCloseTo(hole);
  });
  it("lays the heap where men walk on it, and its lid where its box is", () => {
    for (const b of plan.leaves.filter((l) => l.id!.includes("-step-")))
      expect(Math.abs(heapHeight(b.x, (breachRamp.z0 + breachRamp.z1) / 2) - b.h), b.id).toBeLessThan(0.12);
    const end = lidAt(60);
    expect(Math.hypot(end.x - lidLies.x, end.z - lidLies.z)).toBeLessThan(0.01);
    expect(Math.max(...Array.from({ length: 40 }, (_, i) => lidAt(i / 15).y))).toBeGreaterThan(fortLevels.roof + 9);
  });
  it("goes up once, with its noise, and stands again when the battle begins again", () => {
    const core = Object.fromEntries(
        ["blast", "stoneDust", "shellDust", "shake", "smoulder", "clearHoles"].map((k) => [k, vi.fn()]),
      ) as unknown as Record<string, ReturnType<typeof vi.fn>>,
      part = () => ({ enabled: true, setPosition: vi.fn(), setRotation: vi.fn() }) as unknown as pc.Entity,
      self = { map: fortVauxMap, battle: () => ({ core }), debris: { spawn: vi.fn() } } as unknown as Renderer,
      view = breachViewOf(self, { whole: part(), broken: part(), lids: [{ entity: part(), side: 1 }] }),
      scene = (stage: MomentState["stage"]) => ({ moment: { stage, at: 3000 } }) as unknown as RenderScene;
    for (let tick = 2990; tick < 3000; tick++) drawFortBreach(self, scene("lit"), tick);
    expect(core.blast).not.toHaveBeenCalled();
    for (let tick = 3000; tick < 3120; tick++) drawFortBreach(self, scene(tick < 3018 ? "falling" : "down"), tick);
    expect(core.blast).toHaveBeenCalledTimes(4);
    expect([view.whole.enabled, view.broken.enabled]).toEqual([false, true]);
    drawFortBreach(self, scene("ready"), 1);
    expect([view.whole.enabled, view.broken.enabled]).toEqual([true, false]);
    // A page that joins later finds it down, and nothing bangs.
    drawFortBreach(self, scene("down"), 9000);
    drawFortBreach(self, scene("down"), 9001);
    expect(core.blast).toHaveBeenCalledTimes(4);
    expect(view.broken.enabled).toBe(true);
  });
});
