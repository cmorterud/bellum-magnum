import { describe, it, expect } from "vitest";
import { formatTrialTime, medalFor, nextMedal, recordTrialTime, trialBoard, trialMedals, trialTimes } from "./training-trial";
import { TrainingSession } from "./training";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import { trainingMap } from "./training-map";
import { trainingHUD } from "./training-ui";

const memory = () => {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      data.set(k, v);
    },
  };
};
const begin = (session: TrainingSession) => {
  const g = new Game(new WorldCollision(trainingMap), true, 1, 12345, undefined, {
    map: trainingMap,
    teamSize: 4,
    ambientArtillery: false,
    tanks: false,
  });
  session.begin(g);
  return {
    g,
    step: (ticks = 1) => {
      for (let n = 0; n < ticks; n++) {
        g.step(idle());
        session.observe(g, idle());
      }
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
    expect(recordTrialTime(9000, store).best).toBe(true);
    const slower = recordTrialTime(12000, store);
    expect(slower).toMatchObject({ best: false, rank: 1, previousBest: 9000 });
    const faster = recordTrialTime(8000, store);
    expect(faster).toMatchObject({ best: true, rank: 0, previousBest: 9000 });
    for (const t of [20000, 21000, 22000]) recordTrialTime(t, store);
    expect(trialTimes(store).map((r) => r.ticks)).toEqual([8000, 9000, 12000, 20000, 21000]);
    expect(recordTrialTime(30000, store).rank).toBeUndefined();
    store.setItem("sector-control-training-times", "not json");
    expect(trialTimes(store)).toEqual([]);
  });
  it("lists the dev time among the device's times", () => {
    const store = memory();
    const { times, rank } = recordTrialTime(9000, store, new Date("2026-12-05T12:00:00Z"));
    const rows = trialBoard(times, times[rank!], 8500);
    expect(rows.map((r) => [r.dev ?? false, r.latest ?? false, r.ticks])).toEqual([
      [true, false, 8500],
      [false, true, 9000],
    ]);
    expect(trialBoard(times, undefined, undefined)).toHaveLength(1);
  });
  it("times only a guided course run from the first station along the camp road", () => {
    const session = new TrainingSession();
    const { g, step } = begin(session);
    expect(session.trial).toEqual({ ticks: 0, started: false, splits: [] });
    step(30);
    // Standing still to read the welcome costs nothing.
    expect(session.trial?.ticks).toBe(0);
    expect(trainingHUD(session, g)).toContain("Clock starts when you move");
    for (let n = 0; n < 30; n++) {
      const c = { ...idle(), z: -1 };
      g.step(c);
      session.observe(g, c);
    }
    expect(session.trial?.started).toBe(true);
    expect(session.trial?.ticks).toBeGreaterThan(25);
    session.trial!.ticks = 30;
    expect(trainingHUD(session, g)).toContain("Gold pace");
    session.select(1, false, true);
    expect(session.trial?.ticks).toBe(30);
    session.select(1, true);
    expect(session.trial?.ticks).toBe(30);
    session.select(4);
    expect(session.trial).toBeUndefined();
    session.select(0);
    begin(session);
    expect(session.trial).toEqual({ ticks: 0, started: false, splits: [] });
    session.practice = true;
    expect(session.trial).toBeUndefined();
    const free = new TrainingSession();
    free.free = true;
    begin(free);
    expect(free.trial).toBeUndefined();
    session.progress[3].add("thrust");
    session.restartCourse();
    expect(session.free).toBe(false);
    expect(session.progress.every((d) => !d.size)).toBe(true);
    begin(session);
    expect(session.trial?.ticks).toBe(0);
  });
  it("stops the clock and hands over the time when flag C is secured", () => {
    const session = new TrainingSession();
    begin(session);
    session.trial = { ticks: 4321, started: true, splits: [100, 200, 300, 400, 500, 600, 700, 800, 900] };
    session.select(9, false, true);
    const { g, step } = begin(session);
    for (const goal of ["prepareAssault", "advanceAssault", "clear", "capture"] as const) session.progress[9].add(goal);
    step();
    expect(session.finalePassed).toBe(true);
    expect(session.trial).toBeUndefined();
    expect(session.trialResult).toEqual({ ticks: 4321, splits: [100, 200, 300, 400, 500, 600, 700, 800, 900, 4321] });
    expect(g.tick).toBeGreaterThan(0);
  });
});
describe("training splits", () => {
  it("records the course time when a timed station is passed and flags the split", () => {
    const session = new TrainingSession();
    const { step } = begin(session);
    session.trial = { ticks: 900, started: true, splits: [] };
    for (const goal of session.goals) session.progress[0].add(goal);
    step();
    expect(session.trial?.splits).toEqual([901]);
    expect(session.splitAt).toBe(0);
    step();
    expect(session.trial?.splits).toEqual([901]);
    expect(session.splitAt).toBeUndefined();
  });
});
