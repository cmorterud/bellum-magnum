import { expect, it } from "vitest";
import { dataPoint } from "./field-reports";
import { RoomFaults } from "./server-faults";
import type { FieldContext } from "../src/field-reports";

function room(kept = new Map<string, unknown>()) {
  const points: AnalyticsEngineDataPoint[] = [];
  const storage = {
    get: async (k: string) => kept.get(k),
    put: async (k: string, v: unknown) => void kept.set(k, v),
    delete: async (k: string) => kept.delete(k),
  };
  const env = { BUILD: "abc1234", FIELD_REPORTS: { writeDataPoint: (p?: AnalyticsEngineDataPoint) => p && points.push(p) } };
  return { points, kept, faults: new RoomFaults(env, storage as never) };
}

it("keeps each error once, laid out as a browser's error is", () => {
  const { faults, points } = room();
  const error = new TypeError("no such flag");
  faults.keep("tick", error, { map: "ypres", tick: 900 });
  faults.keep("tick", error, { map: "ypres", tick: 901 });
  expect(points).toHaveLength(1);
  const blobs = points[0].blobs!;
  expect([blobs[1], blobs[3], blobs[10]]).toEqual(["abc1234", "ypres", "[tick] TypeError: no such flag"]);
  const browsers = dataPoint(
    { kind: "error", context: { gpu: "" } as FieldContext, message: "m", where: "w", stack: "s", at: 0, count: 1 },
    ...(["b", "o", "c"] as const),
  );
  expect(blobs).toHaveLength(browsers.blobs!.length);
  expect(points[0].doubles).toHaveLength(browsers.doubles!.length);
});

it("notices a battle that was cut short, and not one that ended", async () => {
  const first = room();
  first.faults.battleBegins("mons");
  const woken = room(first.kept);
  await woken.faults.lookBack();
  await woken.faults.lookBack();
  expect(woken.points.map((p) => [p.blobs![3], p.blobs![10]])).toEqual([["mons", "[room] The room stopped in the middle of a battle"]]);

  const ended = room();
  ended.faults.battleBegins("mons");
  ended.faults.battleEnds();
  const later = room(ended.kept);
  await later.faults.lookBack();
  expect(later.points).toEqual([]);
});

it("never throws without a dataset or storage", async () => {
  const faults = new RoomFaults({}, undefined as never);
  faults.keep("tick", "odd");
  faults.battleBegins("mons");
  faults.battleEnds();
  await faults.lookBack();
});
