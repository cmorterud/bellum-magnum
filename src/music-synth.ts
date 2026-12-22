// The band and the strings of the battle's score (src/music-score.ts), built
// from numbers like the guns in src/gun-synth.ts: a low string section, upper
// strings, a solo cello, horns, cornets, Highland pipes, fifes, a zurna,
// kettledrums, side drum and bass drum. Each instrument is one buffer every
// three semitones, and the player (src/battle-music.ts) bends the nearest one
// to the note. Pure Float32Array DSP with no Web Audio, so the sound bank's
// worker builds it off the page. Nothing here sings or speaks.
import { biquad, highpass, lowpass, rng, type Rendered } from "./gun-synth";

const TAU = Math.PI * 2;
export const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

export type Pitched = "low" | "strings" | "solo" | "short" | "horn" | "cornet" | "pipes" | "drone" | "fife" | "zurna" | "timpani";
export type Unpitched = "tap" | "stroke" | "roll" | "bassDrum" | "timpaniRoll" | "cymbal";
export type Instrument = Pitched | Unpitched;

interface Section {
  /** Lowest and highest note rendered, every `pitchStep` semitones. */
  from: number;
  to: number;
  rate: number;
  seconds: number;
  players: number;
  /** How far the players are out with each other, in cents. */
  spread: number;
  vibrato: { rate: number; cents: number; after: number };
  /** Seconds to speak, and how unevenly the players come in. */
  attack: number;
  ragged: number;
  /** The strength of partial `n` of a note at `f` Hz: as it starts and at its fullest. */
  dark: (n: number, f: number) => number;
  bright: (n: number, f: number) => number;
  /** Loudness over the note, 0..1, which also opens the tone from dark to bright. */
  swell: (t: number) => number;
  /** Bow or breath noise: level, centre Hz. */
  air: [number, number];
  /** Resonances of the body or bell: Hz, Q, dB. */
  body: [number, number, number][];
}

export const pitchStep = 3;
const formant = (f: number, centre: number, width: number) => Math.exp(-(((f - centre) / width) ** 2));
const bowed = (n: number, f: number) => (1 / Math.pow(n, 1.15)) * (n % 5 === 0 ? 0.6 : 1) * (1 / (1 + (n * f) / 5200));
const reed = (n: number, f: number) => (0.25 + formant(n * f, 1500, 900) + 0.45 * formant(n * f, 3000, 900)) / (1 + (n * f) / 9000);

export const sections: Record<Pitched, Section> = {
  low: {
    from: 26,
    to: 53,
    rate: 22050,
    seconds: 3.1,
    players: 6,
    spread: 9,
    vibrato: { rate: 5, cents: 9, after: 0.5 },
    attack: 0.16,
    ragged: 0.05,
    dark: (n, f) => bowed(n, f) / Math.pow(n, 0.5),
    bright: bowed,
    swell: (t) => 0.55 + 0.45 * Math.sin(Math.min(1, t / 1.6) * (Math.PI / 2)),
    air: [0.012, 1700],
    body: [
      [110, 1.2, 3],
      [230, 1.4, 3],
      [520, 1.2, 2],
      [2600, 0.8, -4],
    ],
  },
  strings: {
    from: 50,
    to: 86,
    rate: 24000,
    seconds: 3.1,
    players: 7,
    spread: 11,
    vibrato: { rate: 5.6, cents: 16, after: 0.25 },
    attack: 0.14,
    ragged: 0.06,
    dark: (n, f) => bowed(n, f) / Math.pow(n, 0.5),
    bright: bowed,
    swell: (t) => 0.5 + 0.5 * Math.sin(Math.min(1, t / 1.1) * (Math.PI / 2)),
    air: [0.012, 3200],
    body: [
      [290, 1.5, 3],
      [470, 1.5, 3],
      [1100, 1, 2],
      [3000, 1, -3],
    ],
  },
  solo: {
    from: 45,
    to: 72,
    rate: 24000,
    seconds: 3.1,
    players: 1,
    spread: 0,
    vibrato: { rate: 5.3, cents: 24, after: 0.35 },
    attack: 0.11,
    ragged: 0,
    dark: (n, f) => bowed(n, f) / Math.pow(n, 0.4),
    bright: bowed,
    swell: (t) => 0.6 + 0.4 * Math.sin(Math.min(1, t / 1.0) * (Math.PI / 2)),
    air: [0.02, 2400],
    body: [
      [175, 1.6, 4],
      [400, 1.6, 4],
      [900, 1.3, 2],
      [2400, 1, -2],
    ],
  },
  short: {
    from: 35,
    to: 65,
    rate: 24000,
    seconds: 0.5,
    players: 5,
    spread: 9,
    vibrato: { rate: 5, cents: 0, after: 9 },
    attack: 0.012,
    ragged: 0.012,
    dark: (n, f) => bowed(n, f) / Math.pow(n, 0.7),
    bright: bowed,
    swell: (t) => Math.exp(-t / 0.13),
    air: [0.05, 2200],
    body: [
      [150, 1.3, 4],
      [260, 1.4, 3],
      [600, 1.2, 2],
    ],
  },
  horn: {
    from: 38,
    to: 68,
    rate: 22050,
    seconds: 3.1,
    players: 4,
    spread: 6,
    vibrato: { rate: 4.6, cents: 3, after: 0.8 },
    attack: 0.07,
    ragged: 0.025,
    dark: (n) => 1 / Math.pow(n, 1.9),
    bright: (n, f) => (0.3 + formant(n * f, 480, 420)) / Math.pow(n, 0.75) / (1 + (n * f) / 2200),
    swell: (t) => 0.62 + 0.38 * Math.sin(Math.min(1, t / 0.9) * (Math.PI / 2)),
    air: [0.006, 900],
    body: [[450, 1.1, 3]],
  },
  cornet: {
    from: 56,
    to: 86,
    rate: 24000,
    seconds: 3.1,
    players: 3,
    spread: 5,
    vibrato: { rate: 5.2, cents: 7, after: 0.55 },
    attack: 0.035,
    ragged: 0.014,
    dark: (n) => 1 / Math.pow(n, 1.5),
    bright: (n, f) => (0.35 + formant(n * f, 1350, 900)) / Math.pow(n, 0.45) / (1 + (n * f) / 4500),
    swell: (t) => 0.8 - 0.25 * Math.min(1, t / 0.18) + 0.35 * Math.min(1, Math.max(0, t - 0.18) / 1.1),
    air: [0.006, 2600],
    body: [[1300, 1, 2]],
  },
  pipes: {
    from: 56,
    to: 86,
    rate: 24000,
    seconds: 3.1,
    players: 2,
    spread: 7,
    vibrato: { rate: 5, cents: 0, after: 9 },
    attack: 0.008,
    ragged: 0.006,
    dark: reed,
    bright: reed,
    swell: () => 1,
    air: [0.008, 3000],
    body: [[1100, 1.4, 4]],
  },
  drone: {
    from: 38,
    to: 50,
    rate: 24000,
    seconds: 3.1,
    players: 3,
    spread: 4,
    vibrato: { rate: 5, cents: 0, after: 9 },
    attack: 0.12,
    ragged: 0.02,
    dark: (n, f) => 1 / Math.pow(n, 0.75) / (1 + (n * f) / 2400),
    bright: (n, f) => 1 / Math.pow(n, 0.75) / (1 + (n * f) / 2400),
    swell: () => 1,
    air: [0.004, 900],
    body: [[330, 1.2, 3]],
  },
  fife: {
    from: 68,
    to: 98,
    rate: 32000,
    seconds: 2.2,
    players: 5,
    spread: 13,
    vibrato: { rate: 5.4, cents: 5, after: 0.4 },
    attack: 0.03,
    ragged: 0.018,
    dark: (n) => [0, 1, 0.22, 0.1, 0.03][n] ?? 0,
    bright: (n) => [0, 1, 0.42, 0.2, 0.08, 0.03][n] ?? 0,
    swell: (t) => 0.85 + 0.15 * Math.min(1, t / 0.4),
    air: [0.05, 4200],
    body: [],
  },
  zurna: {
    from: 56,
    to: 86,
    rate: 24000,
    seconds: 3.1,
    players: 1,
    spread: 0,
    vibrato: { rate: 6.2, cents: 28, after: 0.3 },
    attack: 0.02,
    ragged: 0,
    dark: (n, f) => reed(n, f) * (n === 1 ? 0.5 : 1),
    bright: (n, f) => reed(n, f) * (n === 1 ? 0.5 : 1),
    swell: (t) => 0.8 + 0.2 * Math.min(1, t / 0.5),
    air: [0.012, 3400],
    body: [[1900, 1.4, 5]],
  },
  timpani: {
    from: 38,
    to: 50,
    rate: 22050,
    seconds: 2.4,
    players: 1,
    spread: 0,
    vibrato: { rate: 0, cents: 0, after: 9 },
    attack: 0.002,
    ragged: 0,
    dark: () => 0,
    bright: () => 0,
    swell: () => 1,
    air: [0, 0],
    body: [],
  },
};

const tableSize = 2048;
// One cycle of a tone from its partials, kept under the rate's top note.
function cycle(partial: (n: number, f: number) => number, f: number, rate: number, r: () => number) {
  const table = new Float32Array(tableSize + 1),
    top = Math.min(48, Math.floor((rate * 0.44) / f));
  let power = 0;
  for (let n = 1; n <= top; n++) {
    const a = partial(n, f),
      phase = r() * TAU;
    if (a < 1e-4) continue;
    power += a * a;
    for (let i = 0; i < tableSize; i++) table[i] += a * Math.sin((TAU * n * i) / tableSize + phase);
  }
  const scale = 1 / Math.sqrt(power / 2 || 1);
  for (let i = 0; i < tableSize; i++) table[i] *= scale;
  table[tableSize] = table[0];
  return table;
}
const read = (table: Float32Array, phase: number) => {
  const x = phase * tableSize,
    i = Math.floor(x);
  return table[i] + (table[i + 1] - table[i]) * (x - i);
};
// Even loudness across an instrument's notes: by energy, not by the odd spike.
function level(x: Float32Array, rate: number, to = 0.16) {
  const n = Math.min(x.length, Math.round(rate * 0.9));
  let sum = 0,
    top = 0;
  for (let i = 0; i < n; i++) sum += x[i] * x[i];
  let gain = to / Math.sqrt(sum / n || 1);
  for (let i = 0; i < x.length; i++) top = Math.max(top, Math.abs(x[i]) * gain);
  if (top > 0.98) gain *= 0.98 / top;
  for (let i = 0; i < x.length; i++) x[i] *= gain;
  return x;
}

/** One held (or, for `short`, struck) note of a section. */
export function note(instrument: Pitched, midi: number, seed = 1): Rendered {
  if (instrument === "timpani") return timpani(midi, seed);
  const s = sections[instrument],
    rate = s.rate,
    n = Math.round(s.seconds * rate),
    r = rng(seed * 7919 + midi * 131 + instrument.length * 17),
    f = hz(midi),
    out = new Float32Array(n);
  for (let p = 0; p < s.players; p++) {
    const dark = cycle(s.dark, f, rate, r),
      bright = cycle(s.bright, f, rate, r),
      off = s.players > 1 ? ((p / (s.players - 1)) * 2 - 1) * s.spread + (r() - 0.5) * 3 : 0,
      late = r() * s.ragged,
      vibratoRate = s.vibrato.rate * (0.92 + r() * 0.16),
      vibratoAt = r() * TAU,
      driftRate = 0.5 + r() * 0.9,
      driftAt = r() * TAU,
      gain = 0.85 + r() * 0.3;
    let phase = r(),
      step = 0;
    for (let i = 0; i < n; i++) {
      const t = i / rate - late;
      if (t < 0) continue;
      // Pitch moves slowly: working it out every 16th sample is plenty.
      if (i % 16 === 0 || step === 0) {
        const grown = Math.min(1, Math.max(0, t - s.vibrato.after) / 0.6),
          scoop = s.attack > 0.02 ? -14 * Math.exp(-t / 0.05) : 0,
          cents =
            off +
            scoop +
            s.vibrato.cents * grown * Math.sin(TAU * vibratoRate * t + vibratoAt) +
            2.5 * Math.sin(TAU * driftRate * t + driftAt);
        step = (f * Math.pow(2, cents / 1200)) / rate;
      }
      phase += step;
      phase -= Math.floor(phase);
      const loud = s.swell(t),
        open = loud * loud,
        rise = t < s.attack ? Math.sin((t / s.attack) * (Math.PI / 2)) ** 2 : 1;
      out[i] += (read(dark, phase) * (1 - open) + read(bright, phase) * open) * loud * rise * gain;
    }
  }
  if (s.air[0] > 0) {
    const air = new Float32Array(n);
    for (let i = 0; i < n; i++) air[i] = r() * 2 - 1;
    biquad(air, "bp", Math.min(s.air[1], rate * 0.4), 0.7, rate);
    for (let i = 0; i < n; i++) {
      const t = i / rate;
      // More of it as the note starts: the bow biting, the breath catching.
      out[i] += air[i] * s.air[0] * s.players * (1 + 4 * Math.exp(-t / 0.05)) * s.swell(t) * Math.min(1, t / 0.01);
    }
  }
  for (const [at, q, db] of s.body) biquad(out, "peak", at, q, rate, db);
  highpass(out, f * 0.5, rate);
  // The Highland pipes can't stop between notes: a flick of a higher one parts them.
  if (instrument === "pipes") {
    const grace = Math.round(0.032 * rate),
      high = cycle(reed, f * 1.4983, rate, r);
    let phase = 0;
    for (let i = 0; i < grace; i++) {
      phase = (phase + (f * 1.4983) / rate) % 1;
      const share = Math.min(1, (grace - i) / (0.006 * rate), i / (0.003 * rate));
      out[i] = out[i] * (1 - share) + read(high, phase) * share * s.players * 0.8;
    }
  }
  const tail = Math.round(0.08 * rate);
  for (let i = 0; i < tail; i++) out[n - 1 - i] *= i / tail;
  return { rate, data: level(out, rate, instrument === "short" ? 0.13 : 0.16) };
}

// A kettledrum: the skin's few near-harmonic modes over the thud of the stick.
function timpani(midi: number, seed: number, seconds = sections.timpani.seconds): Rendered {
  const rate = sections.timpani.rate,
    n = Math.round(seconds * rate),
    out = new Float32Array(n),
    r = rng(seed * 401 + midi),
    f = hz(midi);
  for (const [ratio, gain, decay] of [
    [1, 1, 0.75],
    [1.504, 0.6, 0.6],
    [1.742, 0.28, 0.35],
    [2, 0.4, 0.45],
    [2.245, 0.18, 0.25],
    [2.494, 0.22, 0.3],
    [0.62, 0.35, 0.09],
  ]) {
    const phase = r() * TAU;
    for (let i = 0; i < n; i++) {
      const t = i / rate;
      out[i] += gain * Math.exp(-t / decay) * Math.sin(TAU * f * ratio * (t + 0.0006 * (1 - Math.exp(-t / 0.03))) + phase);
    }
  }
  const stick = new Float32Array(n);
  for (let i = 0; i < Math.min(n, rate * 0.06); i++) stick[i] = (r() * 2 - 1) * Math.exp(-i / rate / 0.008);
  lowpass(stick, 900, rate, 2);
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    out[i] = (out[i] + stick[i] * 4) * Math.min(1, t / 0.002) * Math.min(1, (seconds - t) / 0.2);
  }
  return { rate, data: peakTo(out, 0.85) };
}
function peakTo(x: Float32Array, to: number) {
  let top = 0;
  for (let i = 0; i < x.length; i++) top = Math.max(top, Math.abs(x[i]));
  for (let i = 0; i < x.length; i++) x[i] *= to / (top || 1);
  return x;
}

// A rope-tension side drum: a deep wooden shell, slack snares.
const drumRate = 32000;
function sideDrum(into: Float32Array, at: number, gain: number, r: () => number, buzz = 1) {
  const start = Math.round(at * drumRate),
    n = Math.min(into.length - start, Math.round(0.3 * drumRate));
  if (n <= 0) return;
  const rattle = new Float32Array(n),
    pitch = 176 * (0.985 + r() * 0.03),
    phase = r() * TAU;
  for (let i = 0; i < n; i++) {
    const t = i / drumRate;
    rattle[i] = (r() * 2 - 1) * Math.exp(-t / 0.075) * Math.min(1, t / 0.0015);
  }
  biquad(rattle, "hp", 900, 0.7, drumRate);
  biquad(rattle, "peak", 3200, 0.8, drumRate, 3);
  lowpass(rattle, 7000, drumRate);
  for (let i = 0; i < n; i++) {
    const t = i / drumRate;
    const skin = Math.sin(TAU * pitch * t + phase) * Math.exp(-t / 0.06) + 0.55 * Math.sin(TAU * pitch * 1.593 * t) * Math.exp(-t / 0.04);
    into[start + i] += gain * (skin * 0.62 * Math.min(1, t / 0.001) + rattle[i] * 0.6 * buzz);
  }
}

/** One stroke (or a roll) on a drum. `take` picks another player's hand. */
export function drum(instrument: Unpitched, take = 0): Rendered {
  const r = rng(take * 977 + instrument.length * 61);
  switch (instrument) {
    case "tap": {
      const x = new Float32Array(Math.round(0.32 * drumRate));
      sideDrum(x, 0, 1, r, 0.8);
      return { rate: drumRate, data: peakTo(lowpass(x, 4200, drumRate), 0.7) };
    }
    case "stroke": {
      // A flam: the light grace stroke just ahead of the accent.
      const x = new Float32Array(Math.round(0.36 * drumRate));
      sideDrum(x, 0, 0.3, r);
      sideDrum(x, 0.024 + r() * 0.006, 1, r);
      return { rate: drumRate, data: peakTo(x, 0.9) };
    }
    case "roll": {
      // Two beats of open double strokes, growing.
      const x = new Float32Array(Math.round(1.55 * drumRate)),
        every = 0.0465;
      for (let i = 0; i * every < 1.24; i++) sideDrum(x, i * every + r() * 0.004, 0.3 + 0.55 * ((i * every) / 1.24) + r() * 0.08, r);
      return { rate: drumRate, data: peakTo(x, 0.85) };
    }
    case "bassDrum": {
      const rate = 22050,
        n = Math.round(1.1 * rate),
        x = new Float32Array(n);
      let phase = 0;
      for (let i = 0; i < n; i++) {
        const t = i / rate;
        phase += (TAU * (50 + take * 2 + 38 * Math.exp(-t / 0.03))) / rate;
        x[i] =
          Math.sin(phase) * Math.exp(-t / 0.3) * Math.min(1, t / 0.002) +
          0.3 * Math.sin(phase * 1.63) * Math.exp(-t / 0.12) +
          0.5 * (r() * 2 - 1) * Math.exp(-t / 0.012);
      }
      lowpass(x, 700, rate, 2);
      for (let i = 0; i < n; i++) x[i] *= Math.min(1, (n - i) / (rate * 0.1));
      return { rate, data: peakTo(x, 0.95) };
    }
    case "timpaniRoll": {
      const rate = sections.timpani.rate,
        n = Math.round(2.9 * rate),
        x = new Float32Array(n),
        hits = [timpani(45, 3, 1).data, timpani(45, 4, 1).data];
      for (let i = 0; i < 34; i++) {
        const start = Math.round((i * 0.077 + r() * 0.006) * rate),
          gain = 0.16 + 0.84 * (i / 34) ** 1.6,
          hit = hits[i % 2];
        for (let k = 0; k < hit.length && start + k < n; k++) x[start + k] += hit[k] * gain;
      }
      return { rate, data: peakTo(x, 0.85) };
    }
    case "cymbal": {
      const n = Math.round(2.6 * drumRate),
        x = new Float32Array(n),
        hiss = new Float32Array(n);
      for (let i = 0; i < n; i++) hiss[i] = r() * 2 - 1;
      biquad(hiss, "hp", 2600, 0.6, drumRate);
      for (let k = 0; k < 26; k++) {
        const f = 420 + 6200 * r() ** 1.4,
          phase = r() * TAU,
          decay = 0.35 + 0.9 * r();
        for (let i = 0; i < n; i++) x[i] += 0.12 * Math.sin((TAU * f * i) / drumRate + phase) * Math.exp(-i / drumRate / decay);
      }
      for (let i = 0; i < n; i++) {
        const t = i / drumRate;
        x[i] =
          (x[i] + hiss[i] * (0.8 * Math.exp(-t / 0.12) + 0.5 * Math.exp(-t / 0.7))) * Math.min(1, t / 0.004) * Math.min(1, (2.6 - t) / 0.3);
      }
      return { rate: drumRate, data: peakTo(x, 0.8) };
    }
  }
}

/** The hall the band plays in: a warm two-second tail, no slap. */
export function hall(rate = 48000): Rendered {
  const r = rng(5501),
    n = Math.round(2.1 * rate),
    channels = [new Float32Array(n), new Float32Array(n)];
  for (const x of channels) {
    for (let i = 0; i < n; i++) {
      const t = i / rate;
      x[i] = t < 0.018 ? 0 : (r() * 2 - 1) * Math.exp(-(t - 0.018) / 0.42) * Math.min(1, (t - 0.018) / 0.03);
    }
    lowpass(x, 3200, rate);
    highpass(x, 140, rate);
    let energy = 0;
    for (let i = 0; i < n; i++) energy += x[i] * x[i];
    for (let i = 0; i < n; i++) x[i] *= 0.7 / Math.sqrt(energy);
  }
  return { rate, data: channels[0], channels };
}

/** The rendered note nearest to `midi`, and how far to bend it (a playback rate). */
export function nearest(instrument: Pitched, midi: number) {
  const { from, to } = sections[instrument];
  const pitch = Math.max(from, Math.min(to, from + Math.round((midi - from) / pitchStep) * pitchStep));
  return { pitch, bend: Math.pow(2, (midi - pitch) / 12) };
}
export const drumTakes: Record<Unpitched, number> = { tap: 4, stroke: 3, roll: 2, bassDrum: 2, timpaniRoll: 1, cymbal: 1 };
export const isPitched = (instrument: Instrument): instrument is Pitched => instrument in sections;
export function pitchesOf(instrument: Pitched) {
  const { from, to } = sections[instrument],
    out: number[] = [];
  for (let p = from; p <= to; p += pitchStep) out.push(p);
  return out;
}
