// The opening's score (src/battle-music.ts plays it): the wait for the whistle,
// then three bars of a march in D minor as you go over, and nothing after.
// Everything is pure: a bar number in, notes out. The tune is our own and no
// army's: each side hears it carried by its own field music (pipes for the
// British, fifes for the Germans, cornets for the French and Anzacs, a zurna
// for the Ottomans).
import type { FactionId } from "./loadouts";
import type { Instrument, Pitched } from "./music-synth";

export const beatsPerBar = 4;
export const tempo = 92;
export const beatSeconds = 60 / tempo;
export const barSeconds = beatsPerBar * beatSeconds;

export interface Note {
  /** Beats from the bar line. */
  at: number;
  /** Beats held; drums ring for as long as they ring. */
  beats: number;
  instrument: Instrument;
  /** MIDI note number; drums have none. */
  pitch?: number;
  /** 0..1 */
  level: number;
}

// ---- The tune ----

type Chord = { root: number; tones: [number, number, number] };
const chord = (root: number, third: number, fifth: number): Chord => ({ root, tones: [root, third, fifth] });
const D = 2,
  E = 4,
  F = 5,
  A = 9,
  Cs = 1;
const Dm = chord(D, F, A),
  AM = chord(A, Cs, E);
// Out from D, a step away, and home: over before the first shots matter.
export const harmony: Chord[] = [Dm, AM, Dm];
// [MIDI, beats], a bar to a row.
export const theme: [number, number][][] = [
  [
    [74, 2],
    [69, 1],
    [74, 1],
  ],
  [
    [76, 2],
    [74, 0.5],
    [73, 1.5],
  ],
  [[74, 4]],
];
/** The band dies away over the last bar. */
const dying = [1, 0.9, 0.55];

/** Who carries the tune for an army. */
export function fieldMusic(faction: FactionId): Pitched {
  if (faction === "british") return "pipes";
  if (faction === "german") return "fife";
  if (faction === "ottoman") return "zurna";
  return "cornet";
}
/** What an army's tune asks of the sound bank besides the band every army has. */
export const fieldInstruments = (faction: FactionId): Pitched[] =>
  faction === "british" ? ["pipes", "drone"] : fieldMusic(faction) === "cornet" ? [] : [fieldMusic(faction)];

// ---- The parts ----

// The lowest note of pitch class `pc` at or above `floor`.
const place = (pc: number, floor: number) => floor + ((((pc - floor) % 12) + 12) % 12);
const near = (pc: number, around: number) => place(pc, around - 5);

function tune(out: Note[], instrument: Instrument, bar: number, level: number, shift = 0) {
  let at = 0;
  for (const [pitch, beats] of theme[bar]) {
    // A tune breathes: the downbeat and the long notes lean.
    out.push({ at, beats, instrument, pitch: pitch + shift, level: level * (at === 0 ? 1 : beats >= 2 ? 0.95 : 0.85) });
    at += beats;
  }
}
function drums(out: Note[], instrument: Instrument, hits: [number, number][], level: number) {
  for (const [at, weight] of hits) out.push({ at, beats: 0.5, instrument, level: level * weight });
}
// The cellos' and violas' running figure under the fight.
const gallop = [0, 0.5, 0.75, 1, 1.5, 1.75, 2, 2.5, 2.75, 3, 3.5, 3.75];
function ostinato(out: Note[], c: Chord, level: number) {
  const root = place(c.root, 38),
    third = place(c.tones[1], root),
    fifth = place(c.tones[2], root),
    line = [root, root, fifth, root, root, third, root, root, fifth, root, third, fifth];
  gallop.forEach((at, i) => {
    out.push({ at, beats: 0.4, instrument: "short", pitch: line[i], level: level * (at % 1 === 0 ? 1 : 0.7) });
  });
}

/** One bar of the wait. `closeness` is how near the whistle is, 0..1. */
export function muster(bar: number, closeness: number): Note[] {
  const out: Note[] = [];
  // Everything sits on D and waits. The heartbeat comes up, then the roll.
  const n = Math.max(0, Math.min(1, closeness));
  out.push({ at: 0, beats: 4, instrument: "low", pitch: 26, level: 0.3 + 0.35 * n });
  out.push({ at: 0, beats: 4, instrument: "low", pitch: 38, level: 0.22 + 0.3 * n });
  drums(
    out,
    "timpani",
    [
      [0, 1],
      [0.5, 0.6],
      [2, 0.9],
      [2.5, 0.55],
    ],
    0.26 + 0.44 * n,
  );
  for (const q of out) if (q.instrument === "timpani") q.pitch = 38;
  if (n > 0.3) out.push({ at: 0, beats: 4, instrument: "strings", pitch: bar % 2 ? 58 : 57, level: 0.26 * n + 0.1 });
  if (n > 0.55) out.push({ at: 0, beats: 4, instrument: "strings", pitch: bar % 2 ? 65 : 62, level: 0.32 * n });
  if (n > 0.45)
    drums(
      out,
      "tap",
      [
        [0, 1],
        [1, 0.7],
        [2, 1],
        [3, 0.7],
        [3.5, 0.8],
      ],
      0.4 * n,
    );
  if (n > 0.75) {
    drums(
      out,
      "roll",
      [
        [0, 0.8],
        [2, 1],
      ],
      0.55 * n,
    );
    out.push({ at: 0, beats: 4, instrument: "timpaniRoll", level: 0.4 * n });
  }
  return out;
}

/** The whistle: the whole band on one D, and the tune, `at` counted in beats from it. */
export function overTheTop(faction: FactionId): Note[] {
  const lead = fieldMusic(faction),
    whole: Note[] = [{ at: 0, beats: 4, instrument: "cymbal", level: 0.42 }];
  for (const [bar, c] of harmony.entries()) {
    const out: Note[] = [],
      root = place(c.root, 26);
    ostinato(out, c, 0.56);
    for (const at of [0, 2]) {
      out.push({ at, beats: 2, instrument: "low", pitch: root, level: 0.5 });
      out.push({ at, beats: 2, instrument: "low", pitch: root + 12, level: 0.42 });
    }
    for (const tone of c.tones) out.push({ at: 0, beats: 4, instrument: "horn", pitch: near(tone, 55), level: 0.44 });
    // The tune: the army's own field music on top, violins under it.
    tune(out, lead, bar, lead === "cornet" ? 0.62 : 0.5, lead === "fife" ? 12 : 0);
    tune(out, "strings", bar, 0.5);
    tune(out, lead === "cornet" ? "strings" : "cornet", bar, 0.32, -12);
    if (lead === "pipes")
      for (const pitch of [38, 45, 50]) out.push({ at: 0, beats: 4, instrument: "drone", pitch, level: pitch === 38 ? 0.26 : 0.18 });
    drums(
      out,
      "stroke",
      [
        [0, 0.8],
        [1, 0.9],
        [2, 0.8],
        [3, 1],
      ],
      0.5,
    );
    drums(
      out,
      "tap",
      [
        [0.5, 0.6],
        [0.75, 0.8],
        [1.5, 0.6],
        [1.75, 0.8],
        [2.5, 0.6],
        [2.75, 0.8],
        [3.5, 0.7],
      ],
      0.38,
    );
    drums(
      out,
      "bassDrum",
      [
        [0, 1],
        [1.5, 0.6],
        [2, 0.9],
      ],
      0.62,
    );
    drums(
      out,
      "timpani",
      [
        [0, 1],
        [2, 0.8],
        [3.5, 0.6],
      ],
      0.55,
    );
    // The kettledrums are tuned to D and A, and take the chord's own.
    for (const q of out) if (q.instrument === "timpani") q.pitch = c.root === A ? 45 : 38;
    for (const q of out) whole.push({ ...q, at: q.at + bar * beatsPerBar, level: q.level * dying[bar] });
  }
  return whole;
}
