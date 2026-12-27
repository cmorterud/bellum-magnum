// Weapon sounds built from numbers: gunshots in layers (the supersonic snap,
// the muzzle blast's bark, the low punch in the chest, the boom rolling away,
// the action working), explosions with earth raining back down, bullet snaps,
// impacts on each material, ricochets, mechanism foley and the room tails the
// battle is heard through. Pure Float32Array DSP with no Web Audio, so a
// worker can build the sound bank off the main thread and node can render
// listening clips. Every sound is seeded, so a variant always sounds the same.

export type Range = "near" | "mid" | "far";
export interface Rendered {
  rate: number;
  data: Float32Array;
  channels?: Float32Array[];
}

const TAU = Math.PI * 2;

export function rng(seed: number) {
  let a = (seed * 2654435761) >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- Small DSP kit, all in place ----

export function lowpass(x: Float32Array, hz: number, rate: number, passes = 1) {
  const a = 1 - Math.exp((-TAU * hz) / rate);
  for (let p = 0; p < passes; p++) {
    let y = 0;
    for (let i = 0; i < x.length; i++) {
      y += a * (x[i] - y);
      x[i] = y;
    }
  }
  return x;
}
export function highpass(x: Float32Array, hz: number, rate: number) {
  const a = 1 - Math.exp((-TAU * hz) / rate);
  let y = 0;
  for (let i = 0; i < x.length; i++) {
    y += a * (x[i] - y);
    x[i] -= y;
  }
  return x;
}
// RBJ cookbook biquad.
export function biquad(x: Float32Array, type: "lp" | "hp" | "bp" | "peak", hz: number, q: number, rate: number, db = 0) {
  const w = (TAU * Math.min(hz, rate * 0.45)) / rate,
    cos = Math.cos(w),
    alpha = Math.sin(w) / (2 * q);
  let b0: number, b1: number, b2: number, a0: number, a1: number, a2: number;
  if (type === "lp") {
    b0 = (1 - cos) / 2;
    b1 = 1 - cos;
    b2 = b0;
    a0 = 1 + alpha;
    a1 = -2 * cos;
    a2 = 1 - alpha;
  } else if (type === "hp") {
    b0 = (1 + cos) / 2;
    b1 = -(1 + cos);
    b2 = b0;
    a0 = 1 + alpha;
    a1 = -2 * cos;
    a2 = 1 - alpha;
  } else if (type === "bp") {
    b0 = alpha;
    b1 = 0;
    b2 = -alpha;
    a0 = 1 + alpha;
    a1 = -2 * cos;
    a2 = 1 - alpha;
  } else {
    const A = Math.pow(10, db / 40);
    b0 = 1 + alpha * A;
    b1 = -2 * cos;
    b2 = 1 - alpha * A;
    a0 = 1 + alpha / A;
    a1 = -2 * cos;
    a2 = 1 - alpha / A;
  }
  b0 /= a0;
  b1 /= a0;
  b2 /= a0;
  a1 /= a0;
  a2 /= a0;
  let x1 = 0,
    x2 = 0,
    y1 = 0,
    y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const x0 = x[i],
      y0 = b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x0;
    y2 = y1;
    y1 = y0;
    x[i] = y0;
  }
  return x;
}
function noise(n: number, r: () => number) {
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = r() * 2 - 1;
  return x;
}
function mix(into: Float32Array, from: Float32Array, gain = 1, offset = 0) {
  const start = Math.max(0, offset);
  for (let i = start; i < into.length && i - offset < from.length; i++) into[i] += from[i - offset] * gain;
  return into;
}
function peak(x: Float32Array) {
  let m = 0;
  for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i]));
  return m;
}
function normalize(x: Float32Array, to = 1) {
  const m = peak(x);
  if (m > 0) for (let i = 0; i < x.length; i++) x[i] *= to / m;
  return x;
}
// Soft clipping: squashes the spikes so the body sits up close to them, which
// is what makes a report sound loud rather than merely bright.
function drive(x: Float32Array, amount: number, to = 0.95) {
  normalize(x);
  const k = Math.tanh(amount);
  for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * amount) / k;
  return normalize(x, to);
}
// Shape a buffer with an envelope function of seconds.
function shape(x: Float32Array, rate: number, env: (t: number) => number) {
  for (let i = 0; i < x.length; i++) x[i] *= env(i / rate);
  return x;
}
// A slow random wobble 0..1 at about `hz`, for rolling tails.
function wobble(n: number, rate: number, hz: number, r: () => number) {
  const x = noise(n, r);
  lowpass(x, hz, rate, 3);
  normalize(x);
  for (let i = 0; i < n; i++) x[i] = 0.5 + 0.5 * x[i];
  return x;
}
// A sine whose frequency follows f(t), with an amplitude envelope.
function sweep(n: number, rate: number, f: (t: number) => number, env: (t: number) => number, phase = 0) {
  const x = new Float32Array(n);
  let ph = phase;
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    ph += (TAU * f(t)) / rate;
    x[i] = Math.sin(ph) * env(t);
  }
  return x;
}
// A one-pole lowpass whose cutoff moves with time, for blasts that darken.
function closingLowpass(x: Float32Array, rate: number, hz: (t: number) => number) {
  let y = 0,
    a = 0;
  for (let i = 0; i < x.length; i++) {
    if ((i & 31) === 0) a = 1 - Math.exp((-TAU * Math.min(hz(i / rate), rate * 0.45)) / rate);
    y += a * (x[i] - y);
    x[i] = y;
  }
  return x;
}
// The supersonic N-wave: a sudden rise, a straight fall through zero, a sudden
// return. A bullet's snap and the front of every report.
function nWave(into: Float32Array, rate: number, at: number, seconds: number, level: number) {
  const n = Math.max(2, Math.round(seconds * rate)),
    o = Math.round(at * rate);
  for (let i = 0; i < n && o + i < into.length; i++) into[o + i] += level * (1 - (2 * i) / (n - 1));
}
// Strike a piece of metal or wood that is held, not hung: a clack of noise over
// a duller body, a second touch as the parts settle, and a crowd of faint, uneven
// modes. A few clean partials sound like a xylophone (Cody, 2026-12-27).
function knock(into: Float32Array, rate: number, at: number, hz: number, level: number, r: () => number, ring = 0.012) {
  const burst = (from: number, centre: number, q: number, decay: number, loud: number) => {
    const x = noise(Math.round((0.002 + decay * 5) * rate), r);
    biquad(x, "bp", Math.min(centre, rate * 0.42), q, rate);
    shape(x, rate, (t) => Math.exp(-t / decay) * Math.min(1, t / 0.0003));
    mix(into, x, level * loud, Math.round(from * rate));
  };
  const settle = at + 0.004 + r() * 0.005;
  burst(at, hz * 2.1, 0.7, 0.0009, 0.55);
  burst(at, hz, 1, ring * 0.55, 1.5);
  burst(at, hz * 0.36, 0.9, ring * 0.9, 2.2);
  burst(settle, hz * (0.7 + r() * 0.5), 1.2, ring * 0.4, 0.6);
  for (let k = 0; k < 10; k++) {
    const f = Math.min(hz * 0.6 * 6 ** ((k + r()) / 10), rate * 0.45),
      decay = ring * (0.35 + r() * 0.6);
    const mode = sweep(
      Math.round(decay * 5 * rate),
      rate,
      () => f,
      (t) => Math.exp(-t / decay) * Math.min(1, t / 0.0003),
      r() * TAU,
    );
    mix(into, mode, level * 0.07, Math.round(at * rate));
  }
}
// A shard of glass struck: a burst of noise and the ring of a few clean partials.
function chime(into: Float32Array, rate: number, at: number, hz: number, level: number, r: () => number, ring: number, partials: number[]) {
  const o = Math.round(at * rate),
    n = Math.round((0.004 + ring * 4) * rate);
  const burst = noise(Math.round(0.003 * rate), r);
  biquad(burst, "bp", hz, 2.5, rate);
  shape(burst, rate, (t) => Math.exp(-t / 0.0009));
  mix(into, burst, level * 2.2, o);
  partials.forEach((p, k) => {
    const f = hz * p * (0.97 + r() * 0.06);
    if (f > rate * 0.45) return;
    const tone = sweep(
      n,
      rate,
      () => f,
      (t) => Math.exp(-t / (ring / (1 + k * 0.6))) * Math.min(1, t / 0.0003),
      r() * TAU,
    );
    mix(into, tone, (level * 0.5) / (1 + k), o);
  });
}
// Metal sliding on metal: a scrape of band-passed noise.
function scrape(into: Float32Array, rate: number, at: number, length: number, from: number, to: number, level: number, r: () => number) {
  const n = Math.round(length * rate),
    s = noise(n, r);
  const band = new Float32Array(n);
  // Band-pass by stepping a biquad over short blocks as the pitch moves.
  const block = 256;
  for (let b = 0; b < n; b += block) {
    const piece = s.slice(b, b + block),
      f = from * Math.pow(to / from, b / n);
    biquad(piece, "bp", f, 1.5, rate);
    band.set(piece, b);
  }
  const grain = wobble(n, rate, 140, r);
  shape(band, rate, (t) => Math.sin(Math.PI * Math.min(1, t / length)) ** 0.6);
  for (let i = 0; i < n; i++) band[i] *= 0.4 + grain[i];
  mix(into, band, level * 3, Math.round(at * rate));
}

// ---- Gunshots ----

export interface ShotVoice {
  weight: number; // 0.35 a small pistol .. 1 a service rifle .. 1.7 the Tankgewehr, 2.5 a field gun
  crack: number; // supersonic snap 0..1 (0 for a subsonic pistol round)
  body: number; // Hz of the blast's bark
  thump: number; // Hz the low punch starts from
  bright: number; // 0..1 high sizzle of the blast
  decay: number; // s, the blast's fall
  tail: number; // s, the boom rolling away
  ring?: number; // Hz of a metal ring (a water jacket's tunk, a pistol's slide)
  mech?: [number, number, number][]; // [s, Hz, level]: the action heard close by
  gain: number; // loudness balance between weapons
}

export function shot(v: ShotVoice, range: Range, seed: number): Rendered {
  const r = rng(seed * 7919 + Math.round(v.body));
  if (range === "far") return farReport(v, r);
  const near = range === "near",
    rate = near ? (v.weight > 2 ? 32000 : 44100) : v.weight > 2 ? 16000 : 24000;
  const jitter = () => 0.92 + r() * 0.16;
  const tail = v.tail * (near ? 1 : 1.7) * jitter();
  const length = (near ? 0.11 : 0.3) + tail + (near && v.mech ? 0.06 : 0);
  const n = Math.round(length * rate),
    out = new Float32Array(n);
  const decay = v.decay * (near ? 1 : 1.9) * jitter();
  // The blast: a burst of noise falling away fast, voiced three ways.
  const blast = noise(n, r);
  shape(blast, rate, (t) => Math.exp(-t / decay) * Math.min(1, t / 0.0004));
  const bark = biquad(biquad(Float32Array.from(blast), "bp", v.body * jitter(), 0.8, rate), "peak", v.body * 2.1, 1.2, rate, 4);
  const sizzle = highpass(Float32Array.from(blast), 2600, rate);
  const low = lowpass(Float32Array.from(blast), 900, rate, 2);
  mix(out, bark, 1.7);
  mix(out, sizzle, v.bright * (near ? 1 : 0.35));
  mix(out, low, 0.9 + v.weight * 0.3);
  // The ground's first reflection a few milliseconds behind, thickening it.
  const bounce = Float32Array.from(bark);
  lowpass(bounce, 2200, rate);
  mix(out, bounce, 0.5, Math.round((0.0035 + r() * 0.004) * rate));
  if (near) {
    // The front of the report: the snap of the bullet leaving and the muzzle's spike.
    nWave(out, rate, 0, 0.00028 + 0.00012 * Math.min(2, v.weight), 1.6 * (0.35 + v.crack));
    nWave(out, rate, 0.0007, 0.0002, 0.5 * v.crack);
  }
  // The body: the thick middle of the report, 200 to 600 Hz, that hangs on
  // for a few hundredths after the bark. It is what a laptop's speakers can
  // carry of a gun's weight.
  const hang = (near ? 0.038 : 0.055) * (0.7 + v.weight * 0.45) * jitter(),
    chest = noise(n, r);
  shape(chest, rate, (t) => (0.75 * Math.exp(-t / hang) + 0.25 * Math.exp(-t / (hang * 3.2))) * Math.min(1, t / 0.0015));
  const thick = biquad(Float32Array.from(chest), "bp", Math.max(230, v.body * 0.62) * jitter(), 0.75, rate);
  mix(thick, biquad(chest, "bp", Math.max(180, v.body * 0.36), 1.1, rate), 0.8);
  mix(out, thick, (near ? 1.5 : 1.1) * (0.75 + v.weight * 0.25));
  // The punch in the chest: a low tone dropping fast, driven until its
  // overtones carry it where there is no bass to be had.
  const punchFall = 0.012 + 0.008 * v.weight;
  const punch = sweep(
    n,
    rate,
    (t) => 62 + (v.thump * 1.15 - 62) * Math.exp(-t / punchFall),
    (t) => Math.exp(-t / (0.016 + 0.018 * v.weight)) * Math.min(1, t / 0.0008),
  );
  for (let i = 0; i < n; i++) punch[i] = Math.tanh(punch[i] * 2.6) * 0.8;
  mix(out, punch, (near ? 0.3 : 0.28) * Math.min(1.6, 0.5 + v.weight * 0.5));
  // The boom rolling away over the ground.
  const roll = noise(n, r);
  // It opens bright off the nearest ground and darkens as it goes out.
  closingLowpass(roll, rate, (t) => (near ? 420 : 360) + (near ? 1900 : 900) * Math.exp(-t / (tail * 0.22)));
  highpass(roll, 110, rate);
  normalize(roll);
  const rolling = wobble(n, rate, 9, r),
    onset = near ? 0.012 : 0.03;
  shape(roll, rate, (t) => (t < onset ? (t / onset) ** 2 : Math.exp(-(t - onset) / (tail / 3.2))));
  for (let i = 0; i < n; i++) roll[i] *= 0.45 + 0.75 * rolling[i];
  mix(out, roll, (near ? 0.4 : 0.48) * (0.6 + v.weight * 0.4));
  if (v.ring) {
    const ring = sweep(
      Math.round(0.12 * rate),
      rate,
      () => v.ring!,
      (t) => Math.exp(-t / 0.035),
      r() * TAU,
    );
    mix(out, ring, near ? 0.16 : 0.05, Math.round(0.002 * rate));
  }
  if (!near) {
    // At a hundred metres the highs have gone and the report has smeared a
    // little through the air and off the nearer ground.
    lowpass(out, 3400, rate, 2);
    for (let k = 0; k < 5; k++) {
      const echo = Float32Array.from(bark);
      lowpass(echo, 1500, rate, 2);
      mix(out, echo, 0.18 / (1 + k * 0.5), Math.round((0.06 + r() * 0.2) * rate));
    }
  }
  let mechanism: Float32Array | undefined;
  if (near && v.mech) {
    mechanism = new Float32Array(n);
    for (const [at, hz, level] of v.mech) knock(mechanism, rate, at * jitter(), hz * jitter(), level, r);
  }
  // Below 60 Hz a small speaker only strains; the headroom goes to what is heard.
  biquad(out, "hp", v.weight > 2 ? 38 : 58, 0.7, rate);
  drive(out, near ? 2.1 + v.weight * 0.35 : 1.4, v.gain);
  if (mechanism) mix(out, mechanism, v.gain * 0.5);
  return { rate, data: out };
}

// Two to four hundred metres off a report is a dull pop with a long roll and
// its echoes coming back off the ridges and the woods.
function farReport(v: ShotVoice, r: () => number): Rendered {
  const rate = 16000,
    length = 1.3 + v.tail * 1.4,
    n = Math.round(length * rate),
    out = new Float32Array(n);
  const pop = noise(n, r);
  shape(pop, rate, (t) => Math.exp(-t / (0.012 + v.decay * 1.5)) * Math.min(1, t / 0.002));
  lowpass(pop, 650 + 250 * v.bright, rate, 2);
  mix(out, pop, 1);
  const punch = sweep(
    n,
    rate,
    (t) => 32 + (v.thump * 0.6 - 32) * Math.exp(-t / 0.04),
    (t) => Math.exp(-t / (0.08 + 0.04 * v.weight)) * Math.min(1, t / 0.004),
  );
  mix(out, punch, 0.25 * v.weight);
  const roll = noise(n, r);
  lowpass(roll, 300, rate, 3);
  normalize(roll);
  const rolling = wobble(n, rate, 5, r);
  const tail = v.tail * 1.3 + 0.35;
  shape(roll, rate, (t) => Math.min(1, t / 0.05) * Math.exp(-t / (tail / 2.5)));
  for (let i = 0; i < n; i++) roll[i] *= 0.2 + rolling[i];
  mix(out, roll, 0.55);
  const first = Float32Array.from(out);
  [
    [0.22 + r() * 0.15, 0.42],
    [0.55 + r() * 0.3, 0.24],
    [1 + r() * 0.35, 0.12],
  ].forEach(([at, level], k) => {
    const echo = Float32Array.from(first);
    lowpass(echo, 500 - k * 110, rate, 2);
    mix(out, echo, level, Math.round(at * rate));
  });
  shape(out, rate, (t) => Math.min(1, (length - t) / 0.2));
  drive(out, 1.3, v.gain * 0.85);
  return { rate, data: out };
}

// ---- Explosions ----

export interface BlastVoice {
  weight: number; // grenade 0.8, field shell 1.4, heavy 2
  crack: number; // the sharp front 0..1
  roar: number; // Hz the roar starts from
  debris: number; // how much earth and stone patters back down
  length: number; // s
  hiss?: number; // a gas shell's release
}

export function blast(v: BlastVoice, range: Range, seed: number): Rendered {
  const r = rng(seed * 104729 + Math.round(v.roar));
  const near = range === "near",
    far = range === "far";
  const rate = near ? 32000 : 16000;
  const length = v.length * (far ? 1.6 : near ? 1 : 1.25),
    n = Math.round(length * rate),
    out = new Float32Array(n);
  const w = v.weight,
    j = () => 0.9 + r() * 0.2;
  // The roar: a wall of noise darkening as it goes.
  const roar = noise(n, r);
  const fast = 0.035 * j(),
    slow = 0.28 * w * j();
  shape(roar, rate, (t) => (0.6 * Math.exp(-t / fast) + 0.4 * Math.exp(-t / slow)) * Math.min(1, t / 0.0008));
  closingLowpass(roar, rate, (t) => (far ? 120 : 260) + (far ? 500 : near ? v.roar : v.roar * 0.45) * Math.exp(-t / 0.11));
  mix(out, roar, near ? 2.2 : 1.6);
  // The concussion: a deep sine thudding down.
  const sub = sweep(
    n,
    rate,
    (t) => 22 + 50 * Math.exp(-t / 0.13),
    (t) => Math.exp(-t / (0.3 * w)) * Math.min(1, t / 0.003),
  );
  mix(out, sub, (far ? 0.7 : 1.2) * Math.min(1.5, w));
  // The rumble after.
  const rumble = noise(n, r);
  lowpass(rumble, far ? 110 : 160, rate, 3);
  normalize(rumble);
  const rolling = wobble(n, rate, far ? 3.5 : 6, r);
  shape(rumble, rate, (t) => Math.min(1, t / 0.04) * Math.exp(-t / (0.55 * w * (far ? 1.8 : 1))));
  for (let i = 0; i < n; i++) rumble[i] *= 0.3 + rolling[i];
  mix(out, rumble, far ? 0.9 : 0.55);
  if (near) nWave(out, rate, 0, 0.0012, 2.4 * v.crack);
  else if (!far) nWave(out, rate, 0, 0.002, 0.6 * v.crack);
  if (v.hiss) {
    // A gas shell's burster is small; the cloud hisses out of the case.
    const hiss = noise(n, r);
    highpass(hiss, 1800, rate);
    lowpass(hiss, far ? 1200 : 6000, rate);
    shape(hiss, rate, (t) => Math.min(1, t / 0.06) * Math.exp(-t / 0.9));
    mix(out, hiss, v.hiss * (far ? 0.1 : 0.35));
  }
  if (far) {
    const first = Float32Array.from(out);
    [
      [0.35 + r() * 0.2, 0.4],
      [0.9 + r() * 0.4, 0.22],
      [1.6 + r() * 0.5, 0.1],
    ].forEach(([at, level], k) => {
      const echo = Float32Array.from(first);
      lowpass(echo, 380 - k * 90, rate, 2);
      mix(out, echo, level, Math.round(at * rate));
    });
  }
  drive(out, near ? 3 : 1.8, 0.95);
  // Earth, stones and splinters coming back down after the burst.
  if (v.debris > 0 && !far) {
    const rain = new Float32Array(n),
      grains = Math.round(70 * v.debris * (near ? 1 : 0.5));
    for (let k = 0; k < grains; k++) {
      const u = r(),
        at = 0.2 + (length - 0.45) * Math.pow(u, 1.7);
      const size = 0.003 + r() * 0.014,
        m = Math.round(size * rate);
      const g = noise(m, r);
      biquad(g, "bp", 600 + r() * (near ? 3800 : 1600), 1.2 + r() * 2, rate);
      shape(g, rate, (t) => Math.exp(-t / (size / 3)));
      mix(rain, g, (0.25 + r() * 0.75) * (1 - u * 0.7), Math.round(at * rate));
    }
    const patter = noise(n, r);
    lowpass(patter, near ? 2800 : 1200, rate);
    highpass(patter, 400, rate);
    shape(patter, rate, (t) => (t < 0.25 ? 0 : Math.min(1, (t - 0.25) / 0.2) * Math.exp(-(t - 0.25) / (length / 4))));
    mix(rain, patter, 0.08);
    mix(out, normalize(rain), (near ? 0.24 : 0.12) * v.debris);
  }
  shape(out, rate, (t) => Math.min(1, (length - t) / 0.15));
  return { rate, data: normalize(out, 0.95) };
}

// ---- A trench mortar leaving its tube ----

export function mortarLaunch(heavy: boolean, range: Range, seed: number): Rendered {
  const r = rng(seed * 31337 + (heavy ? 7 : 3)),
    rate = range === "near" ? 32000 : 16000;
  const n = Math.round((range === "far" ? 1.6 : 0.8) * rate),
    out = new Float32Array(n);
  const base = heavy ? 95 : 140;
  // The hollow "thoonk": the tube's air column driven by the charge.
  const puff = noise(n, r);
  shape(puff, rate, (t) => Math.exp(-t / 0.05) * Math.min(1, t / 0.002));
  biquad(puff, "bp", base * 1.3, 4, rate);
  mix(out, puff, 3);
  mix(
    out,
    sweep(
      n,
      rate,
      (t) => base * (0.65 + 0.35 * Math.exp(-t / 0.06)),
      (t) => Math.exp(-t / 0.13) * Math.min(1, t / 0.003),
    ),
    1,
  );
  const pop = noise(Math.round(0.02 * rate), r);
  highpass(pop, 900, rate);
  shape(pop, rate, (t) => Math.exp(-t / 0.003));
  mix(out, pop, range === "near" ? 0.6 : 0.15);
  if (range === "near") {
    // The steel tube rings, and the bomb's fins whisper up and away.
    mix(
      out,
      sweep(
        Math.round(0.4 * rate),
        rate,
        () => base * 6.3,
        (t) => Math.exp(-t / 0.09),
        0,
      ),
      0.05,
      Math.round(0.003 * rate),
    );
    const away = noise(n, r);
    biquad(away, "bp", 2200, 2, rate);
    shape(away, rate, (t) => (t < 0.04 ? 0 : Math.exp(-(t - 0.04) / 0.12) * Math.min(1, (t - 0.04) / 0.02)));
    mix(out, away, 0.25);
  } else lowpass(out, range === "far" ? 450 : 1400, rate, 2);
  const roll = noise(n, r);
  lowpass(roll, 260, rate, 2);
  shape(roll, rate, (t) => Math.min(1, t / 0.03) * Math.exp(-t / 0.3));
  mix(out, normalize(roll), 0.25);
  return { rate, data: drive(out, 1.8, 0.9) };
}

// ---- A round going by ----

// The snap of a supersonic bullet passing within a few metres: an N-wave,
// its slap off the ground, and the tearing hiss of the air behind it.
export function crack(seed: number): Rendered {
  const r = rng(seed * 4099 + 11),
    rate = 44100,
    n = Math.round(0.2 * rate),
    out = new Float32Array(n);
  nWave(out, rate, 0.001, 0.00025 + r() * 0.00025, 1);
  nWave(out, rate, 0.001 + 0.008 + r() * 0.012, 0.0004, 0.35);
  const zip = noise(n, r);
  biquad(zip, "bp", 3600 + r() * 2500, 1.4, rate);
  shape(zip, rate, (t) => Math.exp(-t / 0.018) * Math.min(1, t / 0.0015));
  mix(out, zip, 0.9);
  const tear = noise(n, r);
  highpass(tear, 5000, rate);
  shape(tear, rate, (t) => Math.exp(-t / 0.045));
  mix(out, tear, 0.12);
  const slap = noise(n, r);
  lowpass(slap, 1500, rate);
  shape(slap, rate, (t) => (t < 0.02 ? 0 : Math.exp(-(t - 0.02) / 0.04)));
  mix(out, slap, 0.18);
  return { rate, data: drive(out, 1.6, 0.95) };
}

// A slower round's whirr going past: no snap, a falling buzz of torn air.
export function whizz(seed: number): Rendered {
  const r = rng(seed * 2909 + 5),
    rate = 44100,
    length = 0.32,
    n = Math.round(length * rate);
  const air = noise(n, r),
    out = new Float32Array(n);
  const from = 2400 + r() * 900,
    to = from * 0.42,
    block = 256;
  for (let b = 0; b < n; b += block) {
    const piece = air.slice(b, b + block),
      f = from * Math.pow(to / from, b / n);
    biquad(piece, "bp", f, 5, rate);
    out.set(piece, b);
  }
  shape(out, rate, (t) => Math.exp(-(((t - 0.11) / 0.065) ** 2)));
  const flutter = sweep(
    n,
    rate,
    (t) => from * 0.5 * Math.pow(0.42, t / length),
    (t) => Math.exp(-(((t - 0.11) / 0.07) ** 2)),
    r() * TAU,
  );
  mix(out, flutter, 0.08);
  return { rate, data: normalize(out, 0.8) };
}

// A round howling off stone or steel.
export function ricochet(seed: number): Rendered {
  const r = rng(seed * 6007 + 3),
    rate = 44100,
    length = 0.45 + r() * 0.35,
    n = Math.round(length * rate),
    out = new Float32Array(n);
  const f0 = 2600 + r() * 1800,
    fall = 0.45 + r() * 0.25,
    wob = 25 + r() * 35;
  const env = (t: number) => Math.min(1, t / 0.012) * Math.exp(-t / (length / 2.2));
  const f = (t: number) => f0 * (1 - fall * (t / length)) * (1 + 0.012 * Math.sin(TAU * wob * t));
  mix(out, sweep(n, rate, f, env, r() * TAU), 0.55);
  mix(
    out,
    sweep(n, rate, (t) => f(t) * 1.51, env, r() * TAU),
    0.12,
  );
  const air = noise(n, r),
    block = 256;
  for (let b = 0; b < n; b += block) {
    const piece = air.slice(b, b + block);
    biquad(piece, "bp", f(b / rate), 8, rate);
    out.set(
      out.slice(b, b + block).map((v, i) => v + piece[i] * 1.2 * env((b + i) / rate)),
      b,
    );
  }
  knock(out, rate, 0, 3800, 0.6, r, 0.004);
  return { rate, data: normalize(out, 0.85) };
}

// ---- Impacts ----

export type ImpactKind = "earth" | "mud" | "sand" | "chalk" | "wood" | "stone" | "metal" | "sandbag" | "water" | "flesh" | "leaf" | "glass";

export function impact(kind: ImpactKind, seed: number): Rendered {
  const r = rng(seed * 8191 + kind.length * 97),
    rate = 32000;
  const n = Math.round((kind === "metal" ? 0.5 : kind === "glass" ? 0.7 : kind === "water" ? 0.3 : 0.25) * rate),
    out = new Float32Array(n);
  const thud = (hz: number, decay: number, level: number) => {
    const x = noise(n, r);
    shape(x, rate, (t) => Math.exp(-t / decay) * Math.min(1, t / 0.0006));
    lowpass(x, hz, rate, 2);
    mix(out, x, level);
  };
  const grit = (hz: number, count: number, spread: number, level: number) => {
    for (let k = 0; k < count; k++) {
      const m = Math.round((0.001 + r() * 0.004) * rate),
        g = noise(m, r);
      biquad(g, "bp", hz * (0.6 + r() * 0.8), 2, rate);
      mix(out, g, level * (0.3 + r() * 0.7), Math.round((0.004 + Math.pow(r(), 1.5) * spread) * rate));
    }
  };
  switch (kind) {
    case "earth":
    case "chalk":
    case "sand":
      nWave(out, rate, 0, 0.0004, 0.5);
      thud(kind === "sand" ? 700 : 900, 0.018, 2.5);
      mix(
        out,
        sweep(
          n,
          rate,
          (t) => 90 + 80 * Math.exp(-t / 0.01),
          (t) => Math.exp(-t / 0.03),
        ),
        0.5,
      );
      grit(kind === "chalk" ? 3200 : 2200, kind === "sand" ? 14 : 9, 0.12, 0.35);
      break;
    case "mud":
      thud(520, 0.03, 2.4);
      mix(
        out,
        sweep(
          n,
          rate,
          (t) => 70 + 60 * Math.exp(-t / 0.015),
          (t) => Math.exp(-t / 0.04),
        ),
        0.6,
      );
      {
        const suck = noise(n, r);
        biquad(suck, "bp", 380, 3, rate);
        shape(suck, rate, (t) => (t < 0.03 ? 0 : Math.exp(-(t - 0.03) / 0.03)));
        mix(out, suck, 1);
      }
      break;
    case "wood":
      nWave(out, rate, 0, 0.0003, 0.7);
      knock(out, rate, 0, 520 + r() * 300, 1.4, r, 0.012);
      thud(1500, 0.01, 0.8);
      grit(2600, 7, 0.09, 0.3);
      break;
    case "stone":
      nWave(out, rate, 0, 0.00025, 1);
      thud(5000, 0.006, 1.6);
      knock(out, rate, 0, 2100 + r() * 900, 0.6, r, 0.006);
      grit(4200, 16, 0.18, 0.45);
      break;
    case "metal":
      nWave(out, rate, 0, 0.0002, 1);
      knock(out, rate, 0, 1100 + r() * 700, 1.2, r, 0.04);
      thud(3000, 0.004, 0.8);
      break;
    case "glass":
      // A lamp chimney: a sharp crack, then the shards ringing on the stones.
      thud(6500, 0.005, 1.4);
      for (let k = 0; k < 13; k++) {
        const at = k < 4 ? r() * 0.012 : 0.05 + Math.pow(r(), 1.4) * 0.45;
        chime(out, rate, at, 3400 + r() * 5200, (k < 4 ? 0.8 : 0.42) * (0.4 + r() * 0.6), r, 0.012 + r() * 0.03, [1, 1.47, 2.09]);
      }
      break;
    case "sandbag":
      thud(420, 0.025, 2.6);
      grit(1500, 5, 0.08, 0.2);
      break;
    case "flesh":
      thud(320, 0.03, 2.4);
      mix(
        out,
        sweep(
          n,
          rate,
          (t) => 85 + 40 * Math.exp(-t / 0.02),
          (t) => Math.exp(-t / 0.045),
        ),
        0.8,
      );
      break;
    case "water": {
      // A plip: the cavity's bubble rising in pitch, then the splash settling.
      mix(
        out,
        sweep(
          n,
          rate,
          (t) => 700 + 1400 * Math.min(1, t / 0.02),
          (t) => Math.exp(-t / 0.018) * Math.min(1, t / 0.001),
        ),
        0.7,
      );
      const splash = noise(n, r);
      highpass(splash, 1200, rate);
      shape(splash, rate, (t) => Math.exp(-t / 0.06) * Math.min(1, t / 0.004));
      mix(out, splash, 0.9);
      grit(3000, 10, 0.2, 0.25);
      break;
    }
    case "leaf": {
      thud(800, 0.015, 1.4);
      const rustle = noise(n, r);
      highpass(rustle, 2000, rate);
      const rough = wobble(n, rate, 60, r);
      shape(rustle, rate, (t) => Math.exp(-t / 0.06));
      for (let i = 0; i < n; i++) rustle[i] *= rough[i];
      mix(out, rustle, 0.8);
      break;
    }
  }
  return { rate, data: drive(out, 1.5, 0.9) };
}

// ---- The mechanism: bolts, clips, magazines ----

type Foley =
  ["knock", number, number, number, number?] | ["scrape", number, number, number, number, number] | ["rustle", number, number, number];
const foleyRecipes: Record<string, Foley[]> = {
  // Lift the handle (a click), draw back along the race.
  boltOpen: [
    ["knock", 0, 1700, 0.9, 0.01],
    ["scrape", 0.025, 0.09, 2200, 3400, 0.5],
    ["knock", 0.115, 2600, 0.6],
  ],
  // Run it forward, the round chambering, turn down and lock.
  boltClose: [
    ["scrape", 0, 0.08, 3200, 2300, 0.5],
    ["knock", 0.075, 1200, 0.8, 0.014],
    ["knock", 0.105, 1900, 1, 0.01],
  ],
  clip: [
    ["knock", 0, 2600, 0.8],
    ["scrape", 0.02, 0.12, 3800, 2600, 0.45],
    ["knock", 0.14, 1800, 0.7],
  ],
  seat: [
    ["knock", 0, 2900, 1, 0.008],
    ["knock", 0.012, 1600, 0.5],
  ],
  strip: [
    ["knock", 0, 3300, 0.6],
    ["knock", 0.035, 3100, 0.55],
    ["knock", 0.07, 3500, 0.5],
    ["knock", 0.1, 2900, 0.55],
    ["knock", 0.13, 3400, 0.5],
    ["scrape", 0.01, 0.16, 4200, 3000, 0.3],
  ],
  clipEject: [
    ["knock", 0, 4800, 0.6, 0.02],
    ["knock", 0.06, 5600, 0.3, 0.03],
  ],
  enbloc: [
    ["scrape", 0, 0.06, 2600, 1800, 0.4],
    ["knock", 0.06, 1100, 1, 0.016],
    ["knock", 0.08, 1700, 0.6],
  ],
  cartridge: [
    ["scrape", 0, 0.05, 3000, 3600, 0.35],
    ["knock", 0.05, 2300, 0.8],
  ],
  cartridges: [
    ["knock", 0, 2600, 0.6],
    ["knock", 0.05, 2700, 0.6],
    ["knock", 0.1, 2500, 0.6],
    ["scrape", 0, 0.14, 3200, 3900, 0.25],
  ],
  magazineOut: [
    ["knock", 0, 1500, 0.8, 0.012],
    ["scrape", 0.012, 0.07, 1800, 1300, 0.45],
  ],
  magazineIn: [
    ["scrape", 0, 0.05, 1300, 2000, 0.4],
    ["knock", 0.05, 2600, 1, 0.01],
    ["knock", 0.062, 1400, 0.6],
  ],
  rack: [
    ["knock", 0, 1900, 0.7],
    ["scrape", 0.015, 0.06, 2600, 3500, 0.5],
    ["knock", 0.08, 2300, 1, 0.01],
    ["knock", 0.1, 1500, 0.6],
  ],
  cylinderOpen: [
    ["knock", 0, 1300, 0.7, 0.014],
    ["scrape", 0.01, 0.1, 2400, 1800, 0.3],
  ],
  cylinderClose: [
    ["knock", 0, 1900, 1, 0.012],
    ["knock", 0.03, 4400, 0.25, 0.03],
  ],
  draw: [
    ["rustle", 0, 0.12, 0.6],
    ["knock", 0.11, 1600, 0.6, 0.012],
  ],
  holster: [
    ["knock", 0, 900, 0.5, 0.012],
    ["rustle", 0.02, 0.14, 0.6],
  ],
  // The trench gun's slide: unlocked and drawn back, the hull thrown out;
  // then run home on a fresh shell. Two heavy strokes with a gap between.
  pumpBack: [
    ["knock", 0, 1100, 0.7, 0.012],
    ["scrape", 0.012, 0.07, 1300, 1900, 0.6],
    ["knock", 0.085, 900, 1, 0.018],
    ["knock", 0.092, 2100, 0.5, 0.01],
  ],
  pumpHome: [
    ["scrape", 0, 0.065, 1900, 1200, 0.6],
    ["knock", 0.066, 800, 1, 0.02],
    ["knock", 0.074, 1700, 0.8, 0.012],
    ["knock", 0.1, 2600, 0.3],
  ],
  // A paper shell thumbed up past the gate into the tube, the stop clicking behind it.
  shell: [
    ["rustle", 0, 0.05, 0.4],
    ["scrape", 0.01, 0.07, 900, 1500, 0.55],
    ["knock", 0.085, 1900, 0.9, 0.008],
    ["knock", 0.1, 700, 0.5, 0.014],
  ],
  // The striker falling on nothing.
  dry: [
    ["knock", 0, 2400, 1, 0.005],
    ["knock", 0.008, 1300, 0.5, 0.008],
  ],
  // The weapon coming up to the eye, and away from it: a sling, a sleeve.
  raise: [
    ["rustle", 0, 0.13, 0.9],
    ["knock", 0.1, 1100, 0.14, 0.01],
  ],
  // A mounted gun's feed cover thrown up and slapped shut.
  coverOpen: [
    ["knock", 0, 1500, 0.8, 0.012],
    ["scrape", 0.02, 0.07, 1500, 2100, 0.3],
    ["knock", 0.11, 620, 0.9, 0.03],
  ],
  coverClose: [
    ["knock", 0, 540, 1, 0.03],
    ["knock", 0.004, 1500, 0.8, 0.014],
  ],
  // A belt drawn through the feed block, round after round over the lip.
  belt: [
    ["rustle", 0, 0.2, 0.5],
    ["knock", 0.02, 2500, 0.4],
    ["knock", 0.055, 2700, 0.45],
    ["knock", 0.09, 2400, 0.5],
    ["knock", 0.125, 2600, 0.45],
    ["knock", 0.16, 2300, 0.6],
  ],
  // The Maxim's crank thrown over and let fly back.
  crank: [
    ["scrape", 0, 0.07, 1100, 1700, 0.5],
    ["knock", 0.08, 760, 0.8, 0.02],
    ["knock", 0.15, 900, 1, 0.022],
    ["knock", 0.158, 2000, 0.6, 0.01],
  ],
  // A field gun's breech swung open, the hot case dragged out and ringing on
  // the trail, the next round slid up the chamber, the block slammed.
  breechOpen: [
    ["knock", 0, 420, 1, 0.045],
    ["scrape", 0.03, 0.12, 700, 1100, 0.5],
    ["knock", 0.16, 340, 0.8, 0.05],
  ],
  shellCase: [
    ["scrape", 0, 0.1, 900, 1500, 0.4],
    ["knock", 0.12, 1250, 0.9, 0.045],
    ["knock", 0.24, 1330, 0.5, 0.04],
    ["knock", 0.33, 1290, 0.25, 0.035],
  ],
  shellIn: [
    ["scrape", 0, 0.2, 500, 950, 0.6],
    ["knock", 0.21, 480, 1, 0.05],
  ],
  breechClose: [
    ["scrape", 0, 0.07, 1000, 700, 0.4],
    ["knock", 0.075, 300, 1, 0.055],
    ["knock", 0.082, 1100, 0.7, 0.025],
  ],
  // A machine gun's lock and feed heard over its own report.
  feed: [
    ["knock", 0, 2200, 0.8],
    ["knock", 0.02, 3100, 0.6],
  ],
};
export const foleyActions = Object.keys(foleyRecipes);

// Held in the hands and bedded in wood, small steel parts sound lower than they are.
const held = (hz: number) => (hz < 700 ? hz : 700 * (hz / 700) ** 0.55);
export function foley(action: string, pitch: number, seed: number): Rendered {
  const recipe = foleyRecipes[action] ?? foleyRecipes.boltClose;
  const r = rng(seed * 1597 + action.length * 37),
    rate = 32000;
  const end = Math.max(...recipe.map((s) => s[1] + (s[0] === "knock" ? 0.06 : (s[2] as number) + 0.03)));
  const out = new Float32Array(Math.round(end * rate));
  const j = () => 0.94 + r() * 0.12;
  for (const step of recipe) {
    if (step[0] === "knock") knock(out, rate, step[1] * j(), held(step[2]) * pitch * j(), step[3], r, step[4] ?? 0.008);
    else if (step[0] === "scrape")
      scrape(out, rate, step[1] * j(), step[2] * j(), held(step[3]) * pitch, held(step[4]) * pitch, step[5], r);
    else {
      // Webbing and leather: soft, broadband, rough.
      const m = Math.round(step[2] * rate),
        x = noise(m, r),
        rough = wobble(m, rate, 40, r);
      biquad(x, "bp", 1400, 0.6, rate);
      for (let i = 0; i < m; i++) x[i] *= rough[i] * Math.sin((Math.PI * i) / m);
      mix(out, x, step[3] * 1.5, Math.round(step[1] * rate));
    }
  }
  return { rate, data: normalize(out, 0.9) };
}

// A spent case ringing on landing, bouncing and rattling still; in mud it
// lands with a dull tick instead.
export function brass(soft: boolean, seed: number): Rendered {
  const r = rng(seed * 409 + (soft ? 1 : 2)),
    rate = 32000,
    out = new Float32Array(Math.round(0.4 * rate));
  const f = 2300 + r() * 900;
  const hits: [number, number][] = soft
    ? [
        [0, 0.5],
        [0.05, 0.2],
      ]
    : [
        [0, 1],
        [0.07 + r() * 0.03, 0.55],
        [0.13 + r() * 0.03, 0.3],
        [0.17 + r() * 0.03, 0.15],
        [0.2, 0.08],
      ];
  for (const [at, level] of hits) knock(out, rate, at, soft ? f * 0.4 : f, level, r, soft ? 0.004 : 0.02);
  return { rate, data: normalize(out, 0.9) };
}

// ---- The flamethrower ----

// The roar of the burning jet, looped seamlessly: low turbulent combustion,
// the hiss of fuel through the nozzle and the crackle of burning drops.
export function flameLoop(seed: number): Rendered {
  const r = rng(seed * 773 + 1),
    rate = 32000,
    length = 1.6,
    fade = 0.3;
  const n = Math.round((length + fade) * rate),
    x = new Float32Array(n);
  const roar = noise(n, r);
  lowpass(roar, 700, rate, 2);
  const turbulence = wobble(n, rate, 14, r);
  for (let i = 0; i < n; i++) roar[i] *= 0.35 + turbulence[i];
  mix(x, normalize(roar), 1);
  const hiss = noise(n, r);
  highpass(hiss, 3000, rate);
  lowpass(hiss, 9000, rate);
  mix(x, normalize(hiss), 0.18);
  for (let k = 0; k < 90; k++) knock(x, rate, r() * (length + fade - 0.02), 900 + r() * 2600, 0.12 + r() * 0.25, r, 0.003);
  // Crossfade the tail over the head so the loop has no seam.
  const m = Math.round(length * rate),
    f = Math.round(fade * rate),
    out = x.slice(0, m);
  for (let i = 0; i < f; i++) {
    const a = i / f;
    out[i] = out[i] * Math.sqrt(a) + x[m + i] * Math.sqrt(1 - a);
  }
  return { rate, data: normalize(out, 0.9) };
}
// The jet catching: a rush of flame blooming open.
export function flameIgnite(seed: number): Rendered {
  const r = rng(seed * 997 + 2),
    rate = 32000,
    n = Math.round(0.6 * rate),
    out = noise(n, r);
  closingLowpass(out, rate, (t) => 200 + 2400 * Math.sin(Math.PI * Math.min(1, t / 0.3)));
  shape(out, rate, (t) => Math.min(1, t / 0.05) * Math.exp(-t / 0.22));
  mix(
    out,
    sweep(
      n,
      rate,
      (t) => 50 + 40 * Math.exp(-t / 0.08),
      (t) => Math.min(1, t / 0.02) * Math.exp(-t / 0.15),
    ),
    0.6,
  );
  return { rate, data: drive(out, 1.5, 0.9) };
}

// ---- Spaces ----

// Impulse responses for the battlefield's spaces, stereo and decorrelated.
// Open country is a long, faint tail with echoes coming back off distant
// tree lines and ridges; a trench is a short, dense slap between its walls.
export type Space = "open" | "woods" | "gully" | "trench" | "sky" | "yard";
// A convolver takes only its context's sample rate, so the caller names it.
export function space(kind: Space, rate = 48000, seed = 1): Rendered {
  const r = rng(seed * 92821 + kind.length * 13);
  const spec = {
    open: {
      length: 2.3,
      early: 0.012,
      decay: 0.55,
      damp: 2200,
      echoes: [
        [0.32, 0.22],
        [0.7, 0.14],
        [1.25, 0.08],
      ],
    },
    woods: {
      length: 2,
      early: 0.008,
      decay: 0.45,
      damp: 3200,
      echoes: [
        [0.09, 0.1],
        [0.16, 0.08],
        [0.24, 0.07],
        [0.38, 0.05],
      ],
    },
    gully: {
      length: 2.4,
      early: 0.02,
      decay: 0.55,
      damp: 2400,
      echoes: [
        [0.18, 0.32],
        [0.44, 0.22],
        [0.83, 0.13],
        [1.3, 0.07],
      ],
    },
    trench: {
      length: 0.55,
      early: 0.003,
      decay: 0.09,
      damp: 4200,
      echoes: [
        [0.009, 0.4],
        [0.017, 0.3],
        [0.026, 0.22],
        [0.041, 0.14],
      ],
    },
    sky: { length: 1.2, early: 0.02, decay: 0.3, damp: 1800, echoes: [] },
    yard: {
      length: 1.2,
      early: 0.006,
      decay: 0.22,
      damp: 3600,
      echoes: [
        [0.035, 0.3],
        [0.07, 0.18],
      ],
    },
  }[kind];
  const n = Math.round(spec.length * rate),
    channels = [new Float32Array(n), new Float32Array(n)];
  for (const [c, x] of channels.entries()) {
    const tail = noise(n, r),
      o = Math.round(spec.early * rate);
    shape(tail, rate, (t) => (t < spec.early ? 0 : Math.exp(-(t - spec.early) / spec.decay) * Math.min(1, (t - spec.early) / 0.02)));
    closingLowpass(tail, rate, (t) => spec.damp * Math.exp(-t / 1.1) + 300);
    mix(x, tail, 0.5);
    for (const [at, level] of spec.echoes) {
      const spread = Math.round((at + (c ? 0.004 : -0.002) + r() * 0.006) * rate);
      const tap = noise(Math.round(0.01 * rate), r);
      lowpass(tap, spec.damp * (1 - at / 3), rate, 2);
      shape(tap, rate, (t) => Math.exp(-t / 0.003));
      mix(x, normalize(tap), level, spread);
    }
    if (o < n) x[o] += 0.1;
  }
  // Scale so the tail's energy, not its peak, is consistent between spaces.
  let energy = 0;
  for (const x of channels) for (let i = 0; i < n; i++) energy += x[i] * x[i];
  const scale = 1 / Math.sqrt(energy / 2);
  for (const x of channels) for (let i = 0; i < n; i++) x[i] *= scale * 0.6;
  return { rate, data: channels[0], channels };
}

// ---- WAV for listening clips and tests ----

export function wav(channels: Float32Array[], rate: number) {
  const n = channels[0].length,
    c = channels.length,
    bytes = new DataView(new ArrayBuffer(44 + n * c * 2));
  const text = (o: number, s: string) => [...s].forEach((ch, i) => bytes.setUint8(o + i, ch.charCodeAt(0)));
  text(0, "RIFF");
  bytes.setUint32(4, 36 + n * c * 2, true);
  text(8, "WAVE");
  text(12, "fmt ");
  bytes.setUint32(16, 16, true);
  bytes.setUint16(20, 1, true);
  bytes.setUint16(22, c, true);
  bytes.setUint32(24, rate, true);
  bytes.setUint32(28, rate * c * 2, true);
  bytes.setUint16(32, c * 2, true);
  bytes.setUint16(34, 16, true);
  text(36, "data");
  bytes.setUint32(40, n * c * 2, true);
  for (let i = 0; i < n; i++)
    for (let k = 0; k < c; k++) bytes.setInt16(44 + (i * c + k) * 2, Math.max(-1, Math.min(1, channels[k][i])) * 32767, true);
  return new Uint8Array(bytes.buffer);
}
