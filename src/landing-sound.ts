// The landing page's soundscape: a front heard from a field miles behind the
// lines. Guns boom far off and their echo rolls along the valley for
// seconds; now and then a machine gun chatters faintly from another sector;
// wind moves low through the grass and skylarks sing high over it all, with an
// officer's whistle far away once in a while. All synthesized in the browser;
// no voices of any kind.
//
// Distance is the whole point: everything is dull (the highs soak into the
// ground over miles), late (echoes off the hills) and wide. Nothing sits close
// to the ear, and nothing hisses: the wind and every echo live below about a
// kilohertz, since a near, breathy noise bed is what makes a soundscape feel
// like someone whispering in your ear.
//
// Silent until the soldier turns it on with the sound toggle; the page then
// remembers the choice, and a soldier who left it on hears it again from
// their first click on a later visit. It fades in over several seconds. While
// the live battle fills the screen the guns are nearer; scrolled down to read,
// they fall back and the larks carry it.

export type SoundscapeEvent =
  | { kind: "gun"; at: number; level: number; pan: number; size: number }
  | { kind: "mg"; at: number; level: number; pan: number; rounds: number; every: number }
  | { kind: "lark"; at: number; level: number; pan: number; length: number; seed: number }
  | { kind: "whistle"; at: number; level: number; pan: number; blasts: number[] };

type Kind = SoundscapeEvent["kind"];
export type Rng = () => number;

/** Average seconds between events of each kind, near the front (hero in view) and back from it. */
export const soundscapeRates = {
  gun: { near: 5.5, far: 9 },
  mg: { near: 16, far: 30 },
  lark: { near: 16, far: 10 },
  whistle: { near: 40, far: 65 },
} as const;

/** Picks the next events in order. Pure: the clock and dice come in. */
export class SoundscapeScheduler {
  private next: Record<Kind, number>;
  private lastWhistle = -Infinity;
  constructor(private rng: Rng, start = 0) {
    // A gun first, once the fade-in has begun; the rest follow.
    this.next = {
      gun: start + 1.2 + rng() * 1.2,
      mg: start + 6 + rng() * 6,
      lark: start + 5 + rng() * 4,
      whistle: start + 18 + rng() * 14,
    };
  }
  private gap(mean: number) {
    // Exponential gaps feel like a real front; a floor keeps them from piling up.
    return Math.max(mean * 0.25, -Math.log(1 - this.rng() * 0.98) * mean);
  }
  /** Every event due before `until`. `near` is 1 with the battle on screen, 0 scrolled away. */
  take(until: number, near: number): SoundscapeEvent[] {
    const out: SoundscapeEvent[] = [];
    const mix = (k: Kind) => soundscapeRates[k].far + (soundscapeRates[k].near - soundscapeRates[k].far) * near;
    const r = this.rng;
    const clampPan = (p: number) => Math.max(-1, Math.min(1, p));
    while (this.next.gun < until) {
      const at = this.next.gun;
      // A roll of drumfire now and then: a battery firing from one sector.
      const roll = r() < 0.2 ? 3 + Math.floor(r() * 4) : 1;
      const pan = (r() * 2 - 1) * 0.8;
      let t = at;
      for (let i = 0; i < roll; i++) {
        out.push({ kind: "gun", at: t, level: (0.45 + r() * 0.55) * (0.6 + 0.4 * near), pan: clampPan(pan + (r() - 0.5) * 0.3), size: r() });
        t += 0.35 + r() * 0.9;
      }
      this.next.gun = t + this.gap(mix("gun"));
    }
    while (this.next.mg < until) {
      const at = this.next.mg;
      // A Maxim's cyclic rate, give or take: 7-10 rounds a second, in bursts.
      out.push({ kind: "mg", at, level: (0.4 + r() * 0.6) * (0.5 + 0.5 * near), pan: (r() * 2 - 1) * 0.9, rounds: 5 + Math.floor(r() * 14), every: 0.1 + r() * 0.035 });
      // Often a second burst from the same gun a moment later.
      this.next.mg = at + (r() < 0.4 ? 1.6 + r() * 2 : this.gap(mix("mg")));
    }
    while (this.next.lark < until) {
      const at = this.next.lark;
      out.push({ kind: "lark", at, level: (0.5 + r() * 0.5) * (0.6 + 0.4 * (1 - near)), pan: (r() * 2 - 1) * 0.7, length: 1.6 + r() * 2.6, seed: Math.floor(r() * 1e9) });
      this.next.lark = at + 3 + this.gap(mix("lark"));
    }
    while (this.next.whistle < until) {
      const at = Math.max(this.next.whistle, this.lastWhistle + 12);
      // One long blast, or a short and a long: the signal along a trench.
      const blasts = r() < 0.5 ? [0.9 + r() * 0.5] : [0.25 + r() * 0.1, 0.8 + r() * 0.4];
      out.push({ kind: "whistle", at, level: 0.6 + r() * 0.4, pan: (r() * 2 - 1) * 0.8, blasts });
      this.lastWhistle = at;
      this.next.whistle = at + 10 + this.gap(mix("whistle"));
    }
    return out.sort((a, b) => a.at - b.at);
  }
}

/** A skylark's phrase: fast notes, high and warbling. Pure, so it can be tested. */
export function larkNotes(seed: number, length: number) {
  let s = seed >>> 0 || 1;
  const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const notes: { at: number; length: number; from: number; to: number; trill: number }[] = [];
  let t = 0, pitch = 3200 + r() * 1400;
  while (t < length) {
    const n = 0.03 + r() * 0.07;
    pitch = Math.max(2400, Math.min(6200, pitch + (r() - 0.5) * 1500));
    notes.push({ at: t, length: n, from: pitch, to: pitch + (r() - 0.45) * 1600, trill: r() < 0.3 ? 22 + r() * 18 : 0 });
    t += n + 0.008 + r() * (r() < 0.12 ? 0.22 : 0.035);
  }
  return notes;
}

// ---- Sounds, rendered once into plain sample arrays (pure, testable) ----

/** A seeded die for the sample renders. */
export function seeded(seed: number): Rng {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

/** Lowpass `x` in place with `poles` one-pole stages at `hz`. */
function lowpass(x: Float32Array, rate: number, hz: number, poles = 1) {
  const a = 1 - Math.exp((-2 * Math.PI * hz) / rate);
  for (let p = 0; p < poles; p++) {
    let y = 0;
    for (let i = 0; i < x.length; i++) x[i] = y += a * (x[i] - y);
  }
  return x;
}

function normalize(x: Float32Array, peak = 1) {
  let m = 0;
  for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i]));
  if (m > 0) for (let i = 0; i < x.length; i++) x[i] *= peak / m;
  return x;
}

/**
 * A gun miles away: a soft low boom with no crack left in it, then the echo
 * rolling back off the hills for seconds, each return later, duller and
 * fainter. `size` 0 is a field gun, 1 a heavy howitzer.
 */
export function farGun(rate: number, size: number, rng: Rng): Float32Array {
  const seconds = 4.5 + size * 2.5;
  const n = Math.floor(rate * seconds);
  const dry = new Float32Array(Math.floor(rate * 2.4));
  // The pressure wave: a low pulse, a cycle or two at the bottom of hearing
  // with an overtone so laptop speakers still hear a boom.
  const f0 = 62 - size * 22;
  for (let i = 0; i < dry.length; i++) {
    const t = i / rate;
    const env = (1 - Math.exp(-t / 0.006)) * Math.exp(-t / (0.16 + size * 0.14));
    dry[i] = env * (Math.sin(2 * Math.PI * f0 * t) + 0.45 * Math.sin(2 * Math.PI * f0 * 2.03 * t + 1.1));
  }
  // The rumble: noise worn down to a low growl, swelling a moment after the boom.
  const rumble = new Float32Array(dry.length);
  for (let i = 0; i < rumble.length; i++) rumble[i] = rng() * 2 - 1;
  lowpass(rumble, rate, 150 + (1 - size) * 110, 4);
  normalize(rumble);
  for (let i = 0; i < rumble.length; i++) {
    const t = i / rate;
    dry[i] += 0.9 * rumble[i] * (1 - Math.exp(-t / 0.05)) * Math.exp(-t / (0.45 + size * 0.4));
  }
  normalize(dry);
  // Echoes off hills and woods: later returns duller and fainter.
  const out = new Float32Array(n);
  out.set(dry);
  const echoes = 4 + Math.floor(rng() * 3);
  for (let k = 0; k < echoes; k++) {
    const delay = 0.35 + (k / echoes) * (2.2 + size) + rng() * 0.4;
    const gain = 0.55 * Math.pow(0.68, k) * (0.7 + rng() * 0.3);
    const echo = lowpass(Float32Array.from(dry), rate, 260 - k * 30, 2);
    const at = Math.floor(delay * rate);
    for (let i = 0; i < echo.length && at + i < n; i++) out[at + i] += gain * echo[i] * 1.6;
  }
  // Fade the last of it so a long render never clicks off.
  const fade = Math.floor(rate * 0.8);
  for (let i = 0; i < fade; i++) out[n - 1 - i] *= i / fade;
  return normalize(out);
}

/**
 * One machine-gun round heard a mile or two off: a short dull knock. The
 * crack and the highs are gone; what is left is a pop around a few hundred
 * hertz.
 */
export function farRound(rate: number, rng: Rng): Float32Array {
  const n = Math.floor(rate * 0.12);
  const x = new Float32Array(n);
  const tone = 150 + rng() * 60;
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const env = (1 - Math.exp(-t / 0.0015)) * Math.exp(-t / 0.018);
    x[i] = env * ((rng() * 2 - 1) * 0.8 + Math.sin(2 * Math.PI * tone * t));
  }
  lowpass(x, rate, 700, 3);
  return normalize(x);
}

/**
 * The open country's tail: dull, not hissing. A few early returns, then a
 * long diffuse roll whose highs die first (cutoff falls from ~900 Hz to ~120).
 */
export function fieldEcho(rate: number, rng: Rng, seconds = 4.5): Float32Array[] {
  const n = Math.floor(rate * seconds);
  return [0, 1].map(() => {
    const x = new Float32Array(n);
    let y1 = 0, y2 = 0;
    for (let i = 0; i < n; i++) {
      const f = i / n;
      const hz = 900 * Math.pow(120 / 900, f);
      const a = 1 - Math.exp((-2 * Math.PI * hz) / rate);
      y1 += a * (rng() * 2 - 1 - y1);
      y2 += a * (y1 - y2);
      x[i] = y2 * Math.pow(1 - f, 2.2) * Math.min(1, i / (rate * 0.06));
    }
    for (let k = 0; k < 6; k++) {
      const at = Math.floor(rate * (0.12 + rng() * 0.9));
      x[at] += (0.3 + rng() * 0.3) * (k % 2 ? -1 : 1);
    }
    lowpass(x, rate, 1000, 1);
    return normalize(x, 0.5);
  });
}

const storageKey = "bellum-landing-sound";

/** The soldier's own choice, if they made one. */
export function soundChoice(): "on" | "off" | undefined {
  try {
    const v = localStorage.getItem(storageKey);
    return v === "on" || v === "off" ? v : undefined;
  } catch { return undefined; }
}
function remember(v: "on" | "off") {
  try { localStorage.setItem(storageKey, v); } catch { /* private mode */ }
}

const speaker = (on: boolean) =>
  `<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/>${on
    ? `<path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>`
    : `<path d="M16.5 9.5l5 5m0-5l-5 5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>`}</svg>`;

/** Overall loudness of the soundscape at full page volume: background, not foreground. */
export const landingMix = { master: 0.5, fadeIn: 2.2, fadeOut: 0.25 } as const;

export class LandingSoundscape {
  private context?: AudioContext;
  private master?: GainNode;
  private far?: BiquadFilterNode;
  private hall?: ConvolverNode;
  private wind?: GainNode;
  private windBand?: BiquadFilterNode;
  private guns: AudioBuffer[] = [];
  private rounds: AudioBuffer[] = [];
  private scheduler?: SoundscapeScheduler;
  private timer = 0;
  private nextGust = 0;
  private on = false;
  private near = 1;
  private level = 0.65;
  private buttons = new Set<HTMLButtonElement>();
  private left = false;

  /** Off for scripted runs; the toggle still works anywhere else. */
  constructor(private allowed = true) {
    document.addEventListener("visibilitychange", () => this.apply());
  }

  get playing() { return this.on; }

  /** A toggle for the page (hero corner, nav bar). */
  button(className: string) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = `landing-sound ${className}`;
    b.addEventListener("click", (e) => { e.stopPropagation(); this.set(!this.on, true); });
    // A repainted menu leaves its old toggles behind.
    for (const old of this.buttons) if (!old.isConnected) this.buttons.delete(old);
    this.buttons.add(b);
    this.paint();
    return b;
  }

  /**
   * Silent until the toggle is pressed. A soldier who turned it on before
   * hears it again from their first click (browsers want a gesture first).
   */
  listen(page: HTMLElement) {
    this.left = false;
    if (!this.allowed || soundChoice() !== "on") return;
    if (navigator.userActivation?.hasBeenActive) { this.set(true, false); return; }
    const first = (e: Event) => {
      // The toggle speaks for itself; Begin leaves the page at once.
      if ((e.target as Element | null)?.closest?.(".landing-sound, #primary")) return;
      page.removeEventListener("pointerdown", first, true);
      if (!this.left && soundChoice() === "on") this.set(true, false);
    };
    page.addEventListener("pointerdown", first, true);
  }

  volume(level: number) {
    this.level = level;
    this.apply();
  }

  /** 1 with the live battle on screen, 0 once scrolled down to read. */
  scene(near: number) {
    this.near = near;
    if (!this.context || !this.far) return;
    const t = this.context.currentTime;
    this.far.frequency.setTargetAtTime(420 + 700 * near, t, 0.8);
  }

  /** The soldier deploys: fade out and let go of the speakers. */
  leave() {
    this.left = true;
    if (this.on) { this.on = false; this.apply(); }
    this.paint();
  }

  private set(on: boolean, chosen: boolean) {
    if (chosen) remember(on ? "on" : "off");
    this.on = on;
    if (on) this.build();
    this.apply();
    this.paint();
  }

  private paint() {
    for (const b of this.buttons) {
      b.setAttribute("aria-pressed", String(this.on));
      b.setAttribute("aria-label", this.on ? "Turn the front's sound off" : "Hear the front");
      b.title = this.on ? "Mute the front" : "Hear the front";
      b.innerHTML = `${speaker(this.on)}<span>${this.on ? "Sound on" : "Sound off"}</span>`;
    }
  }

  private apply() {
    const c = this.context;
    if (!c || !this.master) return;
    const audible = this.on && !document.hidden;
    const t = c.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setTargetAtTime(audible ? landingMix.master * this.level : 0, t, audible ? landingMix.fadeIn : landingMix.fadeOut);
    window.clearInterval(this.timer);
    if (audible) {
      void c.resume();
      this.scheduler ??= new SoundscapeScheduler(Math.random, c.currentTime);
      this.timer = window.setInterval(() => this.tick(), 250);
      this.tick();
    } else {
      // Let the fade finish, then stop the clock so nothing runs behind the match.
      window.setTimeout(() => { if (!this.on || document.hidden) void c.suspend(); }, 1500);
    }
  }

  private buffer(channels: Float32Array[]) {
    const c = this.context!;
    const b = c.createBuffer(channels.length, channels[0].length, c.sampleRate);
    channels.forEach((d, i) => b.copyToChannel(d as Float32Array<ArrayBuffer>, i));
    return b;
  }

  private build() {
    if (this.context) return;
    const c = (this.context = new AudioContext());
    const rate = c.sampleRate, rng = seeded(1916);
    this.master = c.createGain();
    this.master.gain.value = 0;
    const limiter = c.createDynamicsCompressor();
    limiter.threshold.value = -18;
    limiter.ratio.value = 6;
    this.master.connect(limiter).connect(c.destination);
    // Distance: the highs soak into the ground before they reach you.
    this.far = c.createBiquadFilter();
    this.far.type = "lowpass";
    this.far.frequency.value = 420 + 700 * this.near;
    this.far.connect(this.master);
    // The open country's long, dull tail; its return is kept low too.
    this.hall = c.createConvolver();
    this.hall.normalize = true;
    this.hall.buffer = this.buffer(fieldEcho(rate, rng));
    const dull = c.createBiquadFilter();
    dull.type = "lowpass";
    dull.frequency.value = 1400;
    const wet = c.createGain();
    wet.gain.value = 0.7;
    this.hall.connect(dull).connect(wet).connect(this.master);
    this.guns = [0, 0.2, 0.45, 0.7, 0.9, 1].map(size => this.buffer([farGun(rate, size, rng)]));
    this.rounds = [0, 1, 2, 3].map(() => this.buffer([farRound(rate, rng)]));
    // Wind: a low moving body of air, all below a few hundred hertz, its
    // gusts set from the clock (tick) rather than a steady breathing cycle.
    const noise = new Float32Array(rate * 6);
    for (let i = 0; i < noise.length; i++) noise[i] = rng() * 2 - 1;
    lowpass(noise, rate, 400, 1);
    normalize(noise);
    const fold = Math.floor(rate * 0.5);
    for (let i = 0; i < fold; i++) {
      // Cross-fade the loop's seam.
      const k = i / fold, j = noise.length - fold + i;
      noise[i] = noise[i] * k + noise[j] * (1 - k);
    }
    const air = c.createBufferSource();
    air.buffer = this.buffer([noise.subarray(0, noise.length - fold)]);
    air.loop = true;
    this.windBand = c.createBiquadFilter();
    this.windBand.type = "lowpass";
    this.windBand.frequency.value = 220;
    this.windBand.Q.value = 0.9;
    const second = c.createBiquadFilter();
    second.type = "lowpass";
    second.frequency.value = 380;
    this.wind = c.createGain();
    this.wind.gain.value = 0.05;
    const spread = c.createStereoPanner();
    spread.pan.value = -0.2;
    air.connect(this.windBand).connect(second).connect(this.wind).connect(spread).connect(this.master);
    air.start();
  }

  private tick() {
    const c = this.context;
    if (!c || !this.scheduler || !this.on) return;
    // Look a second ahead; anything already late is dropped, not bunched.
    for (const e of this.scheduler.take(c.currentTime + 1, this.near)) {
      if (e.at < c.currentTime - 0.05) continue;
      if (e.kind === "gun") this.gun(e);
      else if (e.kind === "mg") this.mg(e);
      else if (e.kind === "lark") this.lark(e);
      else this.whistle(e);
    }
    this.gust(c.currentTime);
  }

  /** The wind rises and falls at its own pace: a new target every few seconds. */
  private gust(now: number) {
    if (!this.wind || !this.windBand || now < this.nextGust) return;
    const strength = Math.random();
    this.wind.gain.setTargetAtTime(0.025 + strength * 0.075, now, 1.5 + Math.random() * 2);
    this.windBand.frequency.setTargetAtTime(150 + strength * 170, now, 2);
    this.nextGust = now + 3 + Math.random() * 6;
  }

  private out(pan: number, wetness: number, dry: AudioNode, dryLevel = 1) {
    const c = this.context!;
    const p = c.createStereoPanner();
    p.pan.value = pan;
    const direct = c.createGain(), send = c.createGain();
    direct.gain.value = dryLevel;
    send.gain.value = wetness;
    p.connect(direct).connect(dry);
    p.connect(send).connect(this.hall!);
    return p;
  }

  private gun(e: Extract<SoundscapeEvent, { kind: "gun" }>) {
    const c = this.context!;
    const src = c.createBufferSource();
    src.buffer = this.guns[Math.min(this.guns.length - 1, Math.floor(e.size * this.guns.length))];
    src.playbackRate.value = 0.92 + Math.random() * 0.16;
    const g = c.createGain();
    g.gain.value = 0.7 * e.level;
    src.connect(g).connect(this.out(e.pan * 0.9, 0.6, this.far!));
    src.start(e.at);
  }

  private mg(e: Extract<SoundscapeEvent, { kind: "mg" }>) {
    const c = this.context!;
    // A long way off: mostly echo, the rounds themselves faint.
    const out = this.out(e.pan, 0.8, this.far!, 0.6);
    for (let i = 0; i < e.rounds; i++) {
      const src = c.createBufferSource();
      src.buffer = this.rounds[(i + Math.floor(e.at * 7)) % this.rounds.length];
      src.playbackRate.value = 0.95 + Math.random() * 0.1;
      const g = c.createGain();
      g.gain.value = 0.24 * e.level * (0.75 + Math.random() * 0.25);
      src.connect(g).connect(out);
      src.start(e.at + i * e.every + Math.random() * 0.012);
    }
  }

  private lark(e: Extract<SoundscapeEvent, { kind: "lark" }>) {
    const c = this.context!;
    // High in the sky and well off: softened, with some of the field's air.
    const soft = c.createBiquadFilter();
    soft.type = "lowpass";
    soft.frequency.value = 5200;
    soft.connect(this.master!);
    const out = this.out(e.pan, 0.15, soft);
    for (const note of larkNotes(e.seed, e.length)) {
      const t = e.at + note.at;
      const o = c.createOscillator(), g = c.createGain();
      o.frequency.setValueAtTime(note.from, t);
      o.frequency.linearRampToValueAtTime(note.to, t + note.length);
      if (note.trill) {
        const lfo = c.createOscillator(), depth = c.createGain();
        lfo.frequency.value = note.trill;
        depth.gain.value = 260;
        lfo.connect(depth).connect(o.frequency);
        lfo.start(t);
        lfo.stop(t + note.length + 0.02);
      }
      const peak = 0.014 * e.level;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + Math.min(0.012, note.length / 3));
      g.gain.exponentialRampToValueAtTime(0.0001, t + note.length);
      o.connect(g).connect(out);
      o.start(t);
      o.stop(t + note.length + 0.02);
    }
  }

  private whistle(e: Extract<SoundscapeEvent, { kind: "whistle" }>) {
    const c = this.context!;
    // Far off: mostly the field's echo, with the highs worn soft.
    const soft = c.createBiquadFilter();
    soft.type = "lowpass";
    soft.frequency.value = 3400;
    soft.connect(this.master!);
    const out = this.out(e.pan, 1, soft, 0.7);
    let t = e.at;
    for (const length of e.blasts) {
      const o = c.createOscillator(), g = c.createGain();
      o.type = "triangle";
      o.frequency.setValueAtTime(2850, t);
      o.frequency.linearRampToValueAtTime(2950, t + length);
      // The pea rattling inside: a fast flutter of loudness and pitch.
      const pea = c.createOscillator(), depth = c.createGain(), pitch = c.createGain();
      pea.frequency.value = 34;
      depth.gain.value = 0.005 * e.level;
      pitch.gain.value = 70;
      pea.connect(depth).connect(g.gain);
      pea.connect(pitch).connect(o.frequency);
      const peak = 0.01 * e.level;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + 0.03);
      g.gain.setValueAtTime(peak, t + length - 0.06);
      g.gain.exponentialRampToValueAtTime(0.0001, t + length);
      o.connect(g).connect(out);
      for (const n of [o, pea]) { n.start(t); n.stop(t + length + 0.05); }
      t += length + 0.22;
    }
  }
}
