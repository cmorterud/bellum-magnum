import { describe, expect, it } from "vitest";
import { BestMoment, KeptSeconds, RoomToRecord, keepRules } from "./kept-seconds";

const film = (seconds: number, kept = new KeptSeconds()) => {
  for (let i = 0; i < seconds * 30; i++) kept.add({ at: i / 30, lasts: 1 / 30, whole: i % 60 === 0 });
  return kept;
};

describe("the last seconds of a battle", () => {
  it("lets go of what is older, and always begins at a whole picture", () => {
    const kept = film(120);
    expect(kept.end).toBeCloseTo(120);
    const all = kept.cut(0);
    expect(all[0].whole).toBe(true);
    expect(all[0].at).toBeGreaterThanOrEqual(120 - keepRules.back - 5);
    const cut = kept.cut(105, 110);
    expect(cut[0]).toMatchObject({ at: 104, whole: true });
    expect(cut.at(-1)!.at).toBeLessThan(110);
  });
  it("has nothing to give before the first whole picture", () => {
    const kept = new KeptSeconds();
    expect(kept.cut(0)).toEqual([]);
    kept.add({ at: 0, lasts: 0.03, whole: false });
    expect(kept.cut(0)).toEqual([]);
  });
});

describe("the best moment", () => {
  it("is the most kills in a dozen seconds, put aside once its end is recorded", () => {
    const best = new BestMoment();
    best.kill(10);
    expect(best.due(100)).toBeUndefined();
    best.kill(30);
    best.kill(34);
    best.kill(37);
    expect(best.due(38)).toBeUndefined();
    expect(best.due(39)).toMatchObject({ from: 27, to: 39, kills: 3, within: 7 });
    // As many again is no better, and more is.
    for (const at of [60, 61, 62]) best.kill(at);
    expect(best.due(70)).toBeUndefined();
    best.kill(63);
    expect(best.due(63, true)).toMatchObject({ kills: 4 });
    expect(best.best!.kills).toBe(4);
  });
  it("never asks for a longer clip than there may be", () => {
    const best = new BestMoment();
    best.kill(20);
    best.kill(32);
    const { from, to } = best.due(99)!;
    expect(to - from).toBeLessThanOrEqual(keepRules.longest);
    expect(from).toBeLessThan(20);
  });
});

describe("room to record", () => {
  const spell = (room: RoomToRecord, fps: number, seconds: number) => {
    let on = false;
    for (let i = 0; i < fps * seconds; i++) on = room.frame(1000 / fps);
    return on;
  };
  it("begins only once a battle has kept to 60 frames a second, whatever its opening was like", () => {
    const room = new RoomToRecord();
    expect(spell(room, 30, 11)).toBe(false);
    expect(spell(room, 60, 8)).toBe(false);
    expect(spell(room, 60, 8)).toBe(true);
    expect(room.frame(60_000)).toBe(true);
    expect(spell(room, 60, 60)).toBe(true);
  });
  it("leaves a battle alone that runs slower than that, for good", () => {
    const room = new RoomToRecord();
    expect(spell(room, 54, 25)).toBe(false);
    expect(spell(room, 60, 60)).toBe(false);
  });
  it("ends within seconds once a recorded battle slows down", () => {
    const room = new RoomToRecord();
    expect(spell(room, 60, 30)).toBe(true);
    expect(spell(room, 48, 8.5)).toBe(false);
    expect(spell(room, 60, 60)).toBe(false);
  });
});
