import { describe, expect, it } from "vitest";
import { enterHoldRun, holdBest } from "./hold-best";
import { saveKeys } from "./save-store";

const memory = (start?: string) => {
  const kept = new Map(start === undefined ? [] : [[saveKeys.holdBest as string, start]]);
  return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) };
};

describe("Hold the Line's best wave", () => {
  it("keeps the most waves beaten on each battlefield", () => {
    const store = memory();
    expect(enterHoldRun("verdun", 4, store)).toEqual({ before: 0, record: true });
    expect(enterHoldRun("verdun", 3, store)).toEqual({ before: 4, record: false });
    expect(enterHoldRun("trenches", 6, store)).toEqual({ before: 0, record: true });
    expect([holdBest("verdun", store), holdBest("trenches", store), holdBest("village", store)]).toEqual([4, 6, 0]);
  });
  it("reads a damaged entry as nothing", () => {
    for (const bad of ["", "[3]", "null", '{"verdun":"9"}', "{"]) expect(holdBest("verdun", memory(bad))).toBe(0);
  });
});
