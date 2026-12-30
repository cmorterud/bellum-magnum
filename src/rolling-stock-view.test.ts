import { expect, it } from "vitest";
import { runtimeMap } from "./destruction";
import { railheadMap, railheadRules } from "./railhead-map";
import { railheadTrains } from "./railhead-trains";
import { rollingLine, rollingSounds } from "./rolling-stock-view";
import type { Soldier } from "./sim-types";

const west = railheadMap.rollingStock!.find((t) => t.id === "west")!;
const line = (tick: number, x: number, y: number = railheadRules.ground) =>
  rollingLine({ map: railheadMap, tick, phase: "playing", localPlayer: { hp: 100, x, y, z: 0 } as Soldier });

it("tells a man on the rails to get off them, and nobody far away", () => {
  const go = west.first * 30;
  expect(line(go - 200, -7)).toBeUndefined();
  expect(line(go - 60, -7)).toBe("ON THE RAILS · GET CLEAR · 2");
  expect(line(go + 30, -7)).toBe("ON THE RAILS · GET CLEAR");
  expect(line(go - 60, -11)).toBe("WAGONS MOVING · KEEP OFF THE RAILS");
  expect(line(go + 30, -11)).toBe("WAGONS MOVING · KEEP OFF THE RAILS");
  expect(line(go - 60, 16)).toBeUndefined();
  // Up on the footbridge he is in nobody's way.
  expect(line(go + 30, -7, railheadRules.ground + 3.75)).toBeUndefined();
});

it("sounds each whistle, move and stop once", () => {
  const map = runtimeMap(railheadMap),
    heard: string[] = [];
  for (let tick = 0; tick < (west.first + west.every) * 30; tick++)
    for (const s of rollingSounds(map, tick)) if (s.track.id === "west") heard.push(`${s.kind} ${tick}`);
  const go = west.first * 30,
    next = go + west.every * 30;
  expect(heard).toEqual([`whistle ${go - 150}`, `roll ${go}`, `buffers ${go + west.move * 30}`, `whistle ${next - 150}`]);
  // A page that comes to the match late hears nothing of what is past.
  expect(rollingSounds(runtimeMap(railheadMap), 5000)).toEqual([]);
});

it("draws every rolling box inside its own rake's mesh", () => {
  const models = railheadTrains();
  expect(models.map((m) => m.id).sort()).toEqual(railheadMap.rollingStock!.map((t) => t.id).sort());
  for (const { id, mesh } of models) {
    const boxes = railheadMap.boxes.filter((b) => railheadMap.rollingStock!.find((t) => t.id === id)!.boxes.includes(b.id!));
    for (const axis of [0, 2] as const) {
      const drawn = mesh.positions.filter((_, i) => i % 3 === axis),
        [at, size] = axis ? (["z", "d"] as const) : (["x", "w"] as const);
      const low = Math.min(...boxes.map((b) => b[at] - b[size] / 2)),
        high = Math.max(...boxes.map((b) => b[at] + b[size] / 2));
      // Buffers and roof edges stand a hand's breadth proud.
      expect(Math.abs(drawn.reduce((a, b) => Math.min(a, b), Infinity) - low), id).toBeLessThan(0.3);
      expect(Math.abs(drawn.reduce((a, b) => Math.max(a, b), -Infinity) - high), id).toBeLessThan(0.3);
    }
  }
});
