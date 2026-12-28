import { describe, it, expect } from "vitest";
import { formatTrialTime, medalFor, nextMedal, recordTrialTime, trialBoard, trialMedals, trialTimes } from "./training-trial";

const memory = () => {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      data.set(k, v);
    },
  };
};

describe("training time trial", () => {
  it("formats sim time and awards the best medal within reach", () => {
    expect(formatTrialTime(0)).toBe("0:00.0");
    expect(formatTrialTime(30 * 75 + 15)).toBe("1:15.5");
    const [gold, silver, bronze] = trialMedals;
    expect(medalFor(gold.ticks)?.id).toBe("gold");
    expect(medalFor(gold.ticks + 1)?.id).toBe("silver");
    expect(medalFor(bronze.ticks + 1)).toBeUndefined();
    expect(nextMedal(silver.ticks - 1)?.id).toBe("silver");
    expect(gold.ticks).toBeLessThan(silver.ticks);
    expect(silver.ticks).toBeLessThan(bronze.ticks);
  });
  it("keeps the five best runs on this device and marks a new best", () => {
    const store = memory();
    expect(recordTrialTime(1500, store).best).toBe(true);
    const slower = recordTrialTime(2000, store);
    expect(slower).toMatchObject({ best: false, rank: 1, previousBest: 1500 });
    const faster = recordTrialTime(1300, store);
    expect(faster).toMatchObject({ best: true, rank: 0, previousBest: 1500 });
    for (const t of [2300, 2400, 2500]) recordTrialTime(t, store);
    expect(trialTimes(store).map((r) => r.ticks)).toEqual([1300, 1500, 2000, 2300, 2400]);
    expect(recordTrialTime(3000, store).rank).toBeUndefined();
    store.setItem("bellum-magnum.shoot-house-times", "not json");
    expect(trialTimes(store)).toEqual([]);
  });
  it("lists the dev time among the device's times", () => {
    const store = memory();
    const { times, rank } = recordTrialTime(1500, store, new Date("2026-12-05T12:00:00Z"));
    const rows = trialBoard(times, times[rank!], 1400);
    expect(rows.map((r) => [r.dev ?? false, r.latest ?? false, r.ticks])).toEqual([
      [true, false, 1400],
      [false, true, 1500],
    ]);
    expect(trialBoard(times, undefined, undefined)).toHaveLength(1);
  });
});
