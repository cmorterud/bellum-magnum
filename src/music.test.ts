import { describe, expect, it } from "vitest";
import { BattleMusic } from "./battle-music";
import { mapTraits } from "./map-traits";
import type { SoundBank } from "./sound-bank";
import { groupJobs } from "./sound-bank-render";
import { whistleIn } from "./music-situation";
import { hz, isPitched, nearest, note, sections } from "./music-synth";
import { beatSeconds, beatsPerBar, fieldInstruments, fieldMusic, harmony, muster, overTheTop, theme, type Note } from "./music-score";
import type { FactionId } from "./loadouts";
import type { Game } from "./simulation";

const armies: FactionId[] = ["british", "german", "french", "anzac", "ottoman"];

describe("the score", () => {
  it("fills every bar of the tune, and lands on the chord", () => {
    theme.forEach((bar, i) => {
      expect(bar.reduce((sum, [, beats]) => sum + beats, 0)).toBe(beatsPerBar);
      // Whatever is held two beats or longer belongs to the harmony.
      for (const [pitch, beats] of bar) if (beats >= 2) expect(harmony[i].tones).toContain(pitch % 12);
    });
  });
  it("writes only notes its players can reach, for every army", () => {
    const check = (notes: Note[], beats: number) => {
      for (const n of notes) {
        expect(n.at).toBeGreaterThanOrEqual(0);
        expect(n.at).toBeLessThan(beats);
        expect(n.level).toBeGreaterThan(0);
        expect(n.level).toBeLessThanOrEqual(1);
        if (!isPitched(n.instrument)) continue;
        const { from, to } = sections[n.instrument];
        expect(n.pitch, n.instrument).toBeGreaterThanOrEqual(from - 1);
        expect(n.pitch, n.instrument).toBeLessThanOrEqual(to + 2);
        expect(Math.abs(nearest(n.instrument, n.pitch!).bend - 1)).toBeLessThan(0.13);
      }
    };
    for (let bar = 0; bar < 8; bar++) check(muster(bar, bar / 7), beatsPerBar);
    for (const army of armies) check(overTheTop(army), harmony.length * beatsPerBar);
  });
  it("swells to the whistle, then gives the tune to the army's own field music", () => {
    expect(muster(0, 1).length).toBeGreaterThan(muster(0, 0).length);
    for (const army of armies) {
      const players = new Set(overTheTop(army).map((n) => n.instrument));
      expect(players).toContain(fieldMusic(army));
      for (const own of fieldInstruments(army)) expect(players).toContain(own);
    }
  });
});

describe("the instruments", () => {
  it("plays in tune", () => {
    for (const [instrument, midi] of [
      ["horn", 53],
      ["cornet", 74],
      ["pipes", 74],
      ["fife", 86],
    ] as const) {
      const { data, rate } = note(instrument, midi),
        from = Math.round(rate * 0.3),
        n = Math.round(rate * 0.8);
      const strength = (f: number) => {
        let a = 0,
          b = 0;
        for (let i = 0; i < n; i++) {
          const w = Math.sin((Math.PI * i) / n) ** 2 * data[from + i];
          a += w * Math.cos((2 * Math.PI * f * i) / rate);
          b += w * Math.sin((2 * Math.PI * f * i) / rate);
        }
        return Math.hypot(a, b);
      };
      const f = hz(midi),
        on = Math.max(strength(f), strength(f * 1.003), strength(f * 0.997));
      expect(on, instrument).toBeGreaterThan(8 * Math.max(strength(f * 1.06), strength(f * 0.94)));
    }
  });
  it("renders clean, unclipped sound through the sound bank", () => {
    for (const group of ["music:short", "music:stroke", "music:roll", "music:bassDrum", "music:hall:24000"]) {
      const jobs = groupJobs(group);
      expect(jobs.length).toBeGreaterThan(0);
      for (const job of jobs) {
        const { data } = job.render();
        let top = 0;
        for (const v of data) top = Math.max(top, Math.abs(v));
        expect(top).toBeGreaterThan(0.001);
        expect(top).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe("when it plays", () => {
  // An audio clock the test turns by hand, noting when each note starts.
  function band() {
    const starts: number[] = [];
    const param = () => ({ value: 0, setValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} });
    const node = () => ({
      gain: param(),
      pan: param(),
      playbackRate: param(),
      connect: (to: unknown) => to,
      disconnect() {},
      start: (at: number) => starts.push(at),
      stop() {},
    });
    const context = {
      currentTime: 0,
      sampleRate: 48000,
      createGain: node,
      createConvolver: node,
      createStereoPanner: node,
      createBufferSource: node,
    };
    const music = new BattleMusic(context as unknown as BaseAudioContext, node() as unknown as AudioNode);
    music.volume(1);
    music.prepare({ want() {}, take: () => ({ duration: 3 }) } as unknown as SoundBank, "british");
    const play = (from: number, to: number, whistle: number) => {
      for (let t = from; t < to; t += 0.1) {
        context.currentTime = t;
        music.update(Math.max(0, whistle - t));
      }
    };
    return { starts, music, play };
  }
  it("plays through the countdown and falls silent shortly after it", () => {
    const { starts, play } = band();
    play(0, 120, 10);
    expect(starts.filter((t) => t < 10).length).toBeGreaterThan(20);
    expect(starts.filter((t) => t > 10).length).toBeGreaterThan(20);
    expect(Math.max(...starts)).toBeLessThan(10 + harmony.length * beatsPerBar * beatSeconds + 0.3);
  });
  it("is silent for a soldier who joins under way, and plays again next match", () => {
    const { starts, music, play } = band();
    play(0, 60, 0);
    expect(starts).toEqual([]);
    play(60, 90, 65);
    const first = starts.length;
    expect(first).toBeGreaterThan(20);
    // Another countdown in the same match brings nothing back; a new match does.
    play(90, 110, 100);
    expect(starts.length).toBe(first);
    music.reset();
    music.prepare({ want() {}, take: () => ({ duration: 3 }) } as unknown as SoundBank, "british");
    play(110, 130, 120);
    expect(starts.length).toBeGreaterThan(first);
  });
  it("waits for the stand to, or for zero hour until it is whistled", () => {
    const game = (over: object) => ({ tick: 300, standTo: 0, ...over }) as unknown as Game;
    expect(whistleIn(game({}))).toBe(0);
    expect(whistleIn(game({ standTo: 600 }))).toBe(10);
    expect(whistleIn(game({ offensive: { zeroHour: { at: 900, whistled: false } } }))).toBe(20);
    expect(whistleIn(game({ offensive: { zeroHour: { at: 900, whistled: true } } }))).toBe(0);
  });
  it("sets out in silence on Ypres at night, and only there", () => {
    expect(mapTraits({ id: "night-raid" }).quietStart).toBe(true);
    for (const id of ["trenches", "st-eloi", "verdun"]) expect(mapTraits({ id }).quietStart, id).toBeUndefined();
  });
});
