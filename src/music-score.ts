// The battle's score: one march-hymn in D minor, written out a bar at a time
// for as many players as the fighting calls for (src/music-director.ts picks).
// Everything is pure: a passage and a bar number in, notes out. The tune is
// our own, sixteen bars of it, and no army's: each side hears it carried by
// its own field music (pipes for the British, fifes for the Germans, cornets
// for the French and Anzacs, a zurna for the Ottomans).
import type { FactionId } from "./loadouts";
import type { Instrument, Pitched } from "./music-synth";

export const beatsPerBar = 4;
export const barsPerPhrase = 8;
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

/** How much of the band plays, quietest first; `muster` is the wait for the whistle and `hollow` a man down. */
export type Passage = "silent" | "muster" | "hollow" | "lull" | "stir" | "fight" | "climax";

// ---- The tune ----

type Chord = { root: number; tones: [number, number, number] };
const chord = (root: number, third: number, fifth: number): Chord => ({ root, tones: [root, third, fifth] });
const D = 2,
  E = 4,
  F = 5,
  G = 7,
  A = 9,
  Bb = 10,
  C = 0,
  Cs = 1;
const Dm = chord(D, F, A),
  Gm = chord(G, Bb, D),
  BbM = chord(Bb, D, F),
  FM = chord(F, A, C),
  CM = chord(C, E, G),
  AM = chord(A, Cs, E);
export const harmony: [Chord[], Chord[]] = [
  [Dm, BbM, FM, CM, Dm, Gm, AM, Dm],
  [BbM, CM, FM, Dm, Gm, Dm, AM, Dm],
];
// [MIDI, beats], a bar to a row. The first strain climbs out of the low D and
// comes home; the second reaches for the top.
export const theme: [[number, number][][], [number, number][][]] = [
  [
    [
      [74, 2],
      [69, 1],
      [74, 1],
    ],
    [
      [77, 2],
      [76, 1],
      [74, 1],
    ],
    [
      [72, 3],
      [69, 1],
    ],
    [
      [67, 1],
      [72, 1],
      [76, 2],
    ],
    [
      [77, 2],
      [76, 1],
      [74, 1],
    ],
    [
      [79, 2],
      [77, 1],
      [74, 1],
    ],
    [
      [76, 2],
      [74, 0.5],
      [73, 1.5],
    ],
    [[74, 4]],
  ],
  [
    [
      [77, 3],
      [79, 1],
    ],
    [
      [79, 2],
      [76, 1],
      [72, 1],
    ],
    [
      [81, 3],
      [79, 1],
    ],
    [
      [77, 2],
      [74, 2],
    ],
    [
      [79, 2],
      [81, 1],
      [82, 1],
    ],
    [
      [81, 2],
      [77, 2],
    ],
    [
      [76, 2],
      [79, 1],
      [73, 1],
    ],
    [[74, 4]],
  ],
];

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

function tune(out: Note[], instrument: Instrument, strain: 0 | 1, bar: number, level: number, shift = 0) {
  let at = 0;
  for (const [pitch, beats] of theme[strain][bar]) {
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
const steady = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5];
function ostinato(out: Note[], c: Chord, beats: number[], level: number, floor = 38) {
  const root = place(c.root, floor),
    third = place(c.tones[1], root),
    fifth = place(c.tones[2], root),
    line = [root, root, fifth, root, root, third, root, root, fifth, root, third, fifth];
  beats.forEach((at, i) => {
    const pitch = beats.length === 8 ? [root, root, fifth, root, third, root, fifth, root][i] : line[i];
    out.push({ at, beats: 0.4, instrument: "short", pitch, level: level * (at % 1 === 0 ? 1 : 0.7) });
  });
}

export interface BarAsk {
  passage: Passage;
  /** The phrase's strain and the bar within it, 0..7. */
  strain: 0 | 1;
  bar: number;
  faction: FactionId;
  /** Muster only: how near the whistle is, 0..1. */
  near?: number;
}

/** The notes of one bar. */
export function writeBar({ passage, strain, bar, faction, near: closeness = 0 }: BarAsk): Note[] {
  const out: Note[] = [],
    c = harmony[strain][bar],
    last = bar === barsPerPhrase - 1,
    root = place(c.root, 26),
    lead = fieldMusic(faction);
  switch (passage) {
    case "silent":
      // Not quite nothing: far off, now and then, somebody is drumming.
      if (bar === 0 || bar === 4) drums(out, "bassDrum", [[0, 1]], 0.16);
      return out;
    case "muster": {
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
    case "hollow":
      // Down in the mud: the strings hold one cold chord and nobody drums.
      out.push({ at: 0, beats: 4, instrument: "low", pitch: root, level: 0.3 });
      out.push({ at: 0, beats: 4, instrument: "strings", pitch: near(c.tones[2], 74), level: 0.26 });
      if (bar % 2 === 0) out.push({ at: 0, beats: 4, instrument: "strings", pitch: near(c.tones[1], 81), level: 0.17 });
      return out;
    case "lull":
      // One cello remembers the tune, an octave down.
      out.push({ at: 0, beats: 4, instrument: "low", pitch: place(c.root, 33), level: 0.24 });
      out.push({ at: 0, beats: 4, instrument: "strings", pitch: near(c.tones[2], 60), level: 0.16 });
      tune(out, "solo", strain, bar, 0.42, -12);
      return out;
    case "stir":
      // Something is coming: a quiet running bass and a drum tapping the step.
      ostinato(out, c, steady, 0.38);
      out.push({ at: 0, beats: 4, instrument: "low", pitch: place(c.root, 33), level: 0.26 });
      if (bar >= 4) out.push({ at: 0, beats: 4, instrument: "strings", pitch: near(c.tones[1], 60), level: 0.2 });
      drums(
        out,
        "timpani",
        bar % 2
          ? [[0, 0.8]]
          : [
              [0, 1],
              [2.5, 0.6],
            ],
        0.36,
      );
      drums(
        out,
        "tap",
        [
          [1, 0.8],
          [2.5, 0.5],
          [3, 0.9],
        ],
        0.24,
      );
      break;
    case "fight": {
      ostinato(out, c, gallop, 0.55);
      out.push({ at: 0, beats: 2, instrument: "low", pitch: root < 31 ? root + 12 : root, level: 0.42 });
      out.push({ at: 2, beats: 2, instrument: "low", pitch: root < 31 ? root + 12 : root, level: 0.36 });
      // Horns answer in the chord, and hint at the tune from the fifth bar.
      if (bar < 4) {
        for (const [i, tone] of c.tones.entries()) out.push({ at: 0, beats: 3, instrument: "horn", pitch: near(tone, 54), level: 0.3 });
      } else tune(out, "horn", strain, bar, 0.42, -12);
      drums(
        out,
        "stroke",
        [
          [1, 0.9],
          [3, 1],
        ],
        0.42,
      );
      drums(
        out,
        "tap",
        [
          [0, 0.8],
          [0.5, 0.5],
          [0.75, 0.6],
          [1.5, 0.5],
          [2, 0.8],
          [2.5, 0.5],
          [2.75, 0.6],
          [3.5, 0.6],
        ],
        0.32,
      );
      drums(
        out,
        "bassDrum",
        [
          [0, 1],
          [2, 0.75],
        ],
        0.5,
      );
      drums(out, "timpani", [[0, 1]], 0.42);
      if (last) drums(out, "roll", [[2, 1]], 0.4);
      break;
    }
    case "climax": {
      ostinato(out, c, gallop, 0.56);
      for (const at of [0, 2]) {
        out.push({ at, beats: 2, instrument: "low", pitch: root, level: 0.5 });
        out.push({ at, beats: 2, instrument: "low", pitch: root + 12, level: 0.42 });
      }
      for (const tone of c.tones) out.push({ at: 0, beats: 4, instrument: "horn", pitch: near(tone, 55), level: 0.44 });
      // The tune: the army's own field music on top, violins under it.
      tune(out, lead, strain, bar, lead === "cornet" ? 0.62 : 0.5, lead === "fife" ? 12 : 0);
      tune(out, "strings", strain, bar, 0.5);
      tune(out, lead === "cornet" ? "strings" : "cornet", strain, bar, 0.32, -12);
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
      if (bar === 0) out.push({ at: 0, beats: 4, instrument: "cymbal", level: 0.3 });
      if (last) {
        drums(
          out,
          "roll",
          [
            [0, 0.7],
            [2, 1],
          ],
          0.5,
        );
        out.push({ at: 0, beats: 4, instrument: "timpaniRoll", level: 0.45 });
      }
      break;
    }
  }
  // The kettledrums are tuned to D and A: they take whichever the chord holds, and sit out one with neither.
  return out.filter((q) => {
    if (q.instrument === "timpani") q.pitch = c.tones.includes(D) ? 38 : 45;
    return q.instrument !== "timpani" || c.tones.includes(D) || c.tones.includes(A);
  });
}

// ---- Calls over the top of whatever is playing ----

/** The whistle: the whole band on one D. */
export function overTheTop(): Note[] {
  return [
    { at: 0, beats: 1, instrument: "cymbal", level: 0.42 },
    { at: 0, beats: 1, instrument: "bassDrum", level: 0.8 },
    { at: 0, beats: 1, instrument: "timpani", pitch: 38, level: 0.75 },
  ];
}
export type Accent = "gain" | "loss" | "stride";
/** A flag won or lost, or a whole phase carried, in the harmony of the moment. */
export function accent(kind: Accent, strain: 0 | 1, bar: number): Note[] {
  const c = harmony[strain][bar],
    low = near(c.root, 55),
    third = place(c.tones[1], low),
    fifth = place(c.tones[2], low),
    out: Note[] = [];
  const call = (instrument: Instrument, at: number, beats: number, pitch: number, level: number) =>
    out.push({ at, beats, instrument, pitch, level });
  if (kind === "loss") {
    call("horn", 0, 0.75, fifth, 0.5);
    call("horn", 0.75, 0.75, third, 0.45);
    call("horn", 1.5, 2.5, low, 0.45);
    call("low", 1.5, 2.5, place(c.root, 26), 0.45);
    out.push({ at: 1.5, beats: 1, instrument: "bassDrum", level: 0.5 });
    return out;
  }
  const top = kind === "stride" ? 0.62 : 0.5;
  call("horn", 0, 0.5, low, top);
  call("horn", 0.5, 0.5, third, top);
  call("horn", 1, 3, fifth, top);
  call("cornet", 1, 3, fifth + 12, top * 0.8);
  out.push({ at: 1, beats: 1, instrument: "timpani", pitch: 38, level: 0.55 });
  out.push({ at: 0, beats: 1, instrument: "roll", level: 0.35 });
  if (kind === "stride") {
    call("cornet", 2, 2, low + 24, 0.5);
    out.push({ at: 1, beats: 1, instrument: "cymbal", level: 0.4 });
  }
  return out;
}

// ---- The end ----

const chordOf = (out: Note[], at: number, beats: number, bass: number, upper: number[], brass: number, strings: number) => {
  out.push({ at, beats, instrument: "low", pitch: bass, level: strings });
  out.push({ at, beats, instrument: "low", pitch: bass + 12, level: strings * 0.8 });
  for (const pitch of upper) {
    if (brass) out.push({ at, beats, instrument: "horn", pitch, level: brass });
    out.push({ at, beats, instrument: "strings", pitch: pitch + 12, level: strings * 0.8 });
  }
};
/** The closing music, in beats from the last shot: won, lost, or neither. */
export function finale(result: "won" | "lost" | "drawn", faction: FactionId): Note[] {
  const out: Note[] = [];
  if (result === "won") {
    // The second strain's last climb, and home in the major at last.
    const lead = fieldMusic(faction),
      up = lead === "fife" ? 12 : 0;
    const line: [number, number, number][] = [
      [0, 1, 74],
      [1, 1, 76],
      [2, 2, 77],
      [4, 2, 79],
      [6, 1, 81],
      [7, 1, 82],
      [8, 3, 81],
      [11, 1, 79],
      [12, 4, 78],
      [16, 4, 78],
    ];
    for (const [at, beats, pitch] of line) {
      out.push({ at, beats, instrument: lead, pitch: pitch + up, level: lead === "cornet" ? 0.6 : 0.46 });
      out.push({ at, beats, instrument: "strings", pitch, level: 0.48 });
      if (lead !== "cornet") out.push({ at, beats, instrument: "cornet", pitch: pitch - 12, level: 0.34 });
    }
    chordOf(out, 0, 4, 26, [50, 53, 57], 0.4, 0.42);
    chordOf(out, 4, 4, 31, [50, 55, 58], 0.44, 0.45);
    chordOf(out, 8, 4, 33, [49, 52, 57], 0.48, 0.48);
    chordOf(out, 12, 4, 26, [50, 54, 57], 0.55, 0.52);
    chordOf(out, 16, 4, 26, [50, 54, 57], 0.46, 0.44);
    drums(
      out,
      "roll",
      [
        [2, 0.6],
        [6, 0.7],
        [8, 0.8],
        [10, 1],
      ],
      0.5,
    );
    out.push({ at: 8, beats: 4, instrument: "timpaniRoll", level: 0.5 });
    for (const at of [0, 4, 8, 12]) {
      out.push({ at, beats: 1, instrument: "timpani", pitch: at === 8 ? 45 : 38, level: 0.55 });
      out.push({ at, beats: 1, instrument: "bassDrum", level: 0.6 });
    }
    out.push({ at: 12, beats: 4, instrument: "cymbal", level: 0.42 });
    return out;
  }
  // The first strain's last bars on the cello. Lost, it ends on a bare fifth
  // with the drum still walking; drawn, the strings lift it one step short of home.
  const line: [number, number, number][] = [
    [0, 2, 65],
    [2, 1, 64],
    [3, 1, 62],
    [4, 2, 67],
    [6, 1, 65],
    [7, 1, 62],
    [8, 2, 64],
    [10, 2, 61],
    [12, 4, 62],
  ];
  for (const [at, beats, pitch] of line) out.push({ at, beats, instrument: "solo", pitch, level: 0.52 });
  chordOf(out, 0, 4, 26, [50, 53, 57], 0, 0.3);
  chordOf(out, 4, 4, 31, [50, 55, 58], 0, 0.3);
  chordOf(out, 8, 4, 33, [49, 52, 57], 0, 0.3);
  chordOf(out, 12, 4, 26, result === "lost" ? [50, 57] : [50, 53, 57], 0, 0.28);
  chordOf(out, 16, 4, 26, result === "lost" ? [45, 50] : [50, 55, 57], 0, 0.2);
  if (result === "lost")
    for (const at of [0, 4, 8, 12, 16]) out.push({ at, beats: 1, instrument: "bassDrum", level: at === 16 ? 0.25 : 0.38 });
  return out;
}
