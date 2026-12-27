import { describe, expect, it } from "vitest";
import type { SoundCue } from "./battlefield";
import { dangerOf, emphasis, focusRules, SoundFocus } from "./sound-focus";

const cue = (over: Partial<SoundCue>): SoundCue => ({
  kind: "serviceRifle",
  at: { x: 0, y: 0, z: 0 },
  volume: 0.3,
  distance: 10,
  seed: 1,
  ...over,
});

describe("what warns a player", () => {
  it("is an enemy's shot near by, less so with distance, and from any distance once he has shot close by", () => {
    expect(dangerOf(cue({ hostile: true }))).toEqual({ of: "shot", level: 1 });
    const mid = dangerOf(cue({ hostile: true, distance: 50 }))!.level;
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
    expect(dangerOf(cue({ hostile: true, distance: 120 }))).toBeUndefined();
    expect(dangerOf(cue({ hostile: true, distance: 120, aimed: true }))!.level).toBe(1);
  });
  it("is an enemy's step, a passing round and a shell about to land here, never a comrade or himself", () => {
    expect(dangerOf(cue({ kind: "mud", hostile: true, distance: 5 }))!.of).toBe("steps");
    expect(dangerOf(cue({ kind: "crack" }))!.of).toBe("crack");
    expect(dangerOf(cue({ kind: "incoming", distance: 5 }))!.of).toBe("shell");
    expect(dangerOf(cue({ kind: "incoming", distance: 80 }))).toBeUndefined();
    expect(dangerOf(cue({}))).toBeUndefined();
    expect(dangerOf(cue({ local: true }))).toBeUndefined();
  });
  it("sounds louder than the same thing from a comrade", () => {
    for (const kind of ["serviceRifle", "mud"] as const)
      expect(emphasis(cue({ kind, hostile: true, distance: 5 }))).toBeGreaterThan(emphasis(cue({ kind, distance: 5 })) * 1.5);
    expect(emphasis(cue({ local: true }))).toBe(1);
  });
});

function focus() {
  const events: { gain: number; at: number }[][] = [];
  const context = {
    currentTime: 0,
    createGain() {
      const list: { gain: number; at: number }[] = [];
      events.push(list);
      return {
        connect: (to: unknown) => to,
        gain: {
          cancelScheduledValues: (at: number) => list.splice(0, list.length, ...list.filter((e) => e.at < at)),
          setTargetAtTime: (gain: number, at: number) => list.push({ gain, at }),
          setValueAtTime: (gain: number, at: number) => list.push({ gain, at }),
        },
      };
    },
  } as unknown as BaseAudioContext;
  const f = new SoundFocus(context, {} as AudioNode, context.createGain());
  return { f, events };
}
describe("the rest of the battle", () => {
  it("drops back while danger is heard and comes up again after, the ambience with it", () => {
    const { f, events } = focus();
    f.hear(cue({ hostile: true }), 1);
    for (const list of events)
      expect(list).toEqual([
        { gain: focusRules.drop.shot, at: 1 },
        { gain: 1, at: 1 + focusRules.hold.shot },
      ]);
  });
  it("stays as low as the worst of several asks, for as long as the last", () => {
    const { f, events } = focus();
    f.hear(cue({ hostile: true }), 1);
    f.hear(cue({ hostile: true, distance: 60 }), 1.1);
    expect(events[0].at(-1)).toEqual({ gain: 1, at: 1.1 + focusRules.hold.shot });
    expect(events[0].filter((e) => e.gain < 1).every((e) => e.gain === focusRules.drop.shot)).toBe(true);
  });
  it("holds comrades and the far battle, never the player's own sounds, danger or a near burst", () => {
    const { f } = focus();
    expect(f.back(cue({}))).toBe(true);
    expect(f.back(cue({ kind: "artillery", distance: 200 }))).toBe(true);
    expect(f.back(cue({ kind: "artillery", distance: 20 }))).toBe(false);
    expect(f.back(cue({ local: true }))).toBe(false);
    expect(f.back(cue({ hostile: true }))).toBe(false);
  });
});
