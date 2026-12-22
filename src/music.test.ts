import { describe, expect, it } from "vitest";
import { groupJobs } from "./sound-bank-render";
import { MusicDirector, directorRules, type Situation } from "./music-director";
import { situation, stirs } from "./music-situation";
import { hz, isPitched, nearest, note, sections } from "./music-synth";
import {
  accent,
  barSeconds,
  barsPerPhrase,
  beatsPerBar,
  fieldInstruments,
  fieldMusic,
  finale,
  harmony,
  theme,
  writeBar,
  type Note,
  type Passage,
} from "./music-score";
import type { FactionId } from "./loadouts";
import type { Game } from "./simulation";
import type { Event } from "./sim-types";

const armies: FactionId[] = ["british", "german", "french", "anzac", "ottoman"];
const passages: Passage[] = ["silent", "muster", "hollow", "lull", "stir", "fight", "climax"];
const phrase = (passage: Passage, faction: FactionId = "british") =>
  ([0, 1] as const).flatMap((strain) =>
    Array.from({ length: barsPerPhrase }, (_, bar) => writeBar({ passage, strain, bar, faction, near: bar / 7 })),
  );
const calm: Situation = { waiting: 0, down: false, floor: 0 };

describe("the score", () => {
  it("fills every bar of the tune, and lands on the chord", () => {
    for (const strain of [0, 1] as const)
      theme[strain].forEach((bar, i) => {
        expect(bar.reduce((sum, [, beats]) => sum + beats, 0)).toBe(beatsPerBar);
        // Whatever is held two beats or longer belongs to the harmony.
        for (const [pitch, beats] of bar) if (beats >= 2) expect(harmony[strain][i].tones).toContain(pitch % 12);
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
    for (const army of armies) {
      for (const passage of passages) for (const bar of phrase(passage, army)) check(bar, beatsPerBar);
      for (const result of ["won", "lost", "drawn"] as const) check(finale(result, army), 20);
    }
    for (const kind of ["gain", "loss", "stride"] as const) for (let bar = 0; bar < 8; bar++) check(accent(kind, 1, bar), beatsPerBar);
  });
  it("adds players as the fighting grows, and gives the tune to the army's own field music", () => {
    const busy = (["silent", "lull", "stir", "fight", "climax"] as const).map((p) => phrase(p).flat().length);
    for (let i = 1; i < busy.length; i++) expect(busy[i]).toBeGreaterThan(busy[i - 1]);
    for (const army of armies) {
      const players = new Set(
        phrase("climax", army)
          .flat()
          .map((n) => n.instrument),
      );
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

describe("the director", () => {
  const play = (d: MusicDirector, bars: number, now: Situation = calm, heat?: number) =>
    Array.from({ length: bars }, () => {
      if (heat !== undefined) d.stir(heat);
      const plan = d.next(now);
      d.cool(barSeconds);
      return plan;
    });
  const count = (plans: { passage: Passage }[], passage: Passage) => plans.filter((p) => p.passage === passage).length;

  it("rests far more than it plays when nothing is happening", () => {
    const quiet = play(new MusicDirector(), 120);
    expect(count(quiet, "silent")).toBeGreaterThan(80);
    expect(count(quiet, "lull")).toBeGreaterThanOrEqual(8);
    expect(count(quiet, "lull") + count(quiet, "silent")).toBe(120);
  });
  it("comes in at the next bar when a fight starts, and dies away after it", () => {
    const d = new MusicDirector();
    play(d, 3);
    d.stir(0.6);
    expect(d.next(calm)).toEqual({ passage: "fight", strain: 0, bar: 0 });
    const after = play(d, 40);
    expect(after.at(-1)!.passage === "silent" || after.at(-1)!.passage === "lull").toBe(true);
  });
  it("never keeps the full band going without a rest", () => {
    const long = play(new MusicDirector(), 200, { ...calm, floor: 1 }, 1);
    let run = 0,
      longest = 0;
    for (const p of long) longest = Math.max(longest, (run = p.passage === "climax" ? run + 1 : 0));
    expect(longest).toBe(directorRules.climaxPhrases * barsPerPhrase);
    expect(count(long, "fight")).toBeGreaterThan(40);
  });
  it("waits for the whistle, then plays the tune from its first bar", () => {
    const d = new MusicDirector();
    expect(play(d, 5, { ...calm, waiting: 9 }).every((p) => p.passage === "muster")).toBe(true);
    d.charge();
    expect(d.next(calm)).toEqual({ passage: "climax", strain: 0, bar: 0 });
  });
  it("goes hollow when you are down, then quiet, and forgets a battle on reset", () => {
    const d = new MusicDirector();
    d.stir(1);
    d.next(calm);
    const down = play(d, 20, { ...calm, down: true });
    expect(down[0].passage).toBe("hollow");
    expect(down.at(-1)!.passage).toBe("silent");
    d.reset();
    expect(d.warmth).toBe(0);
    expect(d.next(calm).passage).toBe("silent");
  });
});

describe("what the battle asks of it", () => {
  const game = (over: object = {}) =>
    ({
      phase: "playing",
      tick: 300,
      standTo: 0,
      duration: 14400,
      localPlayerId: 0,
      localPlayer: { id: 0, x: 0, z: 0, hp: 100 },
      players: [
        { x: 0, z: 0 },
        { x: 5, z: 0 },
        { x: 200, z: 0 },
      ],
      sectors: [{ x: 3, z: 0, contested: false }],
      ...over,
    }) as unknown as Game;
  it("reads the whistle, a man down, a contested flag and the last minute", () => {
    expect(situation(game())).toEqual(calm);
    expect(situation(game({ standTo: 600 })).waiting).toBe(10);
    expect(situation(game({ localPlayer: { hp: 0, x: 0, z: 0 } })).down).toBe(true);
    expect(situation(game({ sectors: [{ x: 3, z: 0, contested: true }] })).floor).toBeGreaterThanOrEqual(directorRules.fight);
    expect(situation(game({ tick: 14000 })).floor).toBeGreaterThanOrEqual(directorRules.climax);
  });
  it("is stirred by your own fight, not one across the field", () => {
    const e = (over: object) => ({ id: 1, tick: 1, ...over }) as Event;
    expect(stirs(game(), e({ type: "damage", actor: 0, source: 2 }))).toBeGreaterThan(0);
    expect(stirs(game(), e({ type: "damage", actor: 1, source: 2 }))).toBe(0);
    expect(stirs(game(), e({ type: "death", actor: 1 }))).toBeGreaterThan(0);
    expect(stirs(game(), e({ type: "death", actor: 2 }))).toBe(0);
  });
});
