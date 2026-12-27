// What a rider hears: his own horse's feet falling one by one in the pace he
// goes at, the ground shaking under a hundred more, the wind in his ears, the
// horse's breath on every stride, and the sabre. Made here, like the rest of
// the battle's sound; nothing is recorded.
import type { BattleAudio } from "../battle-audio";
import { cleanup, output, playChargeYell, playWhistle } from "../charge-audio";
import type { V3 } from "../engine/vec";
import type { Event } from "../sim-types";
import { gaits, type HorseClip } from "./gait";

const noise = (n: number) => {
  let s = n * 2654435761;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2147483648 - 1;
  };
};
/** One hoof on hard dry ground, added into `out` at `at`: a knock, the thump under it, and the grit it throws. */
function hoof(out: Float32Array, rate: number, at: number, level: number, pitch: number, seed: number) {
  const n = noise(seed + 1);
  let low = 0,
    phase = 0;
  for (let i = 0; i < rate * 0.17 && at + i < out.length; i++) {
    const t = i / rate;
    phase += (2 * Math.PI * pitch * (52 + 95 * Math.exp(-t * 60))) / rate;
    low += (n() - low) * 0.32;
    const knock = low * Math.exp(-t * 105) * 1.5,
      thump = Math.sin(phase) * Math.exp(-t * 27),
      grit = low * Math.exp(-t * 24) * 0.17;
    out[at + i] += (thump * 0.8 + knock + grit) * level * Math.min(1, t * 900);
  }
}
export const hoofRules = { kinds: 4, rumble: 3.6 };
/** The sounds themselves, at this rate: single hooves, and a loop of a great many together. */
export function hoofSounds(rate: number) {
  const single = Array.from({ length: hoofRules.kinds }, (_, k) => {
    const out = new Float32Array(Math.ceil(rate * 0.18));
    hoof(out, rate, 0, 0.8, 0.9 + k * 0.08, k * 31);
    return out;
  });
  const size = Math.ceil(rate * hoofRules.rumble),
    wide = new Float32Array(size + Math.ceil(rate * 0.2)),
    n = noise(77);
  // Twenty-two horses' worth of the gallop's four beats, each with his own time.
  // Six far hooves mixed in at many times, rather than each worked out anew.
  const far = Array.from({ length: 6 }, (_, k) => {
    const out = new Float32Array(Math.ceil(rate * 0.18));
    hoof(out, rate, 0, 0.2, 0.68 + k * 0.05, k * 97 + 11);
    return out;
  });
  const beats = 9,
    stride = hoofRules.rumble / beats;
  for (let h = 0; h < 22; h++) {
    const own = Math.abs(n()) * stride,
      near = 0.25 + Math.abs(n()) * 0.75;
    for (let b = 0; b < beats; b++)
      for (const fall of gaits.gallop.falls) {
        const at = (own + (b + fall) * stride + n() * 0.012 + hoofRules.rumble) % hoofRules.rumble;
        const beat = far[(h * 5 + b) % far.length],
          from = Math.floor(at * rate);
        for (let i = 0; i < beat.length; i++) wide[from + i] += beat[i] * near;
      }
  }
  // What runs over the end belongs to the beginning: the loop has no seam.
  const loop = wide.slice(0, size);
  for (let i = size; i < wide.length; i++) loop[i - size] += wide[i];
  return { single, loop };
}

export interface Heard {
  /** The player's own horse: his pace, and strides run so far. Off his feet or off the ground, none. */
  own?: { clip: HorseClip; strides: number };
  speed: number;
  /** How much of the mass is near enough to feel, 0 to 1, and how fast it goes. */
  mass: number;
  pace: number;
}
export class RideAudio {
  private hooves?: AudioBuffer[];
  private bed?: { source: AudioBufferSourceNode; wind: AudioBufferSourceNode; gain: GainNode; tone: BiquadFilterNode; air: GainNode };
  private strides?: number;
  // Worked out while the field loads, not at the first hoofbeat.
  private made = hoofSounds(22050);
  private n = 0;
  private make(audio: BattleAudio) {
    const c = audio.context,
      { single, loop } = this.made,
      buffer = (data: Float32Array) => {
        const b = c.createBuffer(1, data.length, 22050);
        b.getChannelData(0).set(data);
        return b;
      };
    this.hooves = single.map(buffer);
    const hiss = new Float32Array(22050 * 3),
      n = noise(5);
    let low = 0;
    for (let i = 0; i < hiss.length; i++) hiss[i] = low += (n() - low) * 0.2;
    // Its ends meet, so the wind has no tick in it.
    for (let i = 0; i < 2205; i++) hiss[i] = (hiss[i] * i + hiss[hiss.length - 2205 + i] * (2205 - i)) / 2205;
    const source = c.createBufferSource(),
      wind = c.createBufferSource(),
      gain = c.createGain(),
      tone = c.createBiquadFilter(),
      air = c.createGain();
    source.buffer = buffer(loop);
    wind.buffer = buffer(hiss.subarray(0, hiss.length - 2205));
    source.loop = wind.loop = true;
    gain.gain.value = air.gain.value = 0;
    tone.type = "lowpass";
    tone.frequency.value = 400;
    source.connect(tone).connect(gain).connect(audio.bus);
    wind.connect(air).connect(audio.bus);
    source.start();
    wind.start();
    this.bed = { source, wind, gain, tone, air };
  }
  update(audio: BattleAudio, heard: Heard) {
    if (!audio.live) return;
    if (!this.bed) this.make(audio);
    const t = audio.context.currentTime,
      bed = this.bed!,
      share = Math.min(1, heard.pace / 11.6);
    bed.gain.gain.setTargetAtTime(0.62 * heard.mass * share ** 0.8, t, 0.25);
    bed.tone.frequency.setTargetAtTime(260 + 2400 * heard.mass * share, t, 0.3);
    bed.source.playbackRate.setTargetAtTime(0.55 + 0.45 * share, t, 0.4);
    bed.air.gain.setTargetAtTime(0.13 * Math.min(1.2, heard.speed / 11.6) ** 2, t, 0.3);
    this.feet(audio, heard.own);
  }
  private feet(audio: BattleAudio, own: Heard["own"]) {
    const was = this.strides;
    this.strides = own?.strides;
    if (!own || was === undefined || own.strides < was || own.strides - was > 0.8) return;
    if (own.clip === "stand" || own.clip === "jump" || own.clip === "fall" || own.clip === "drink") return;
    const g = gaits[own.clip],
      hard = 0.1 + 0.16 * Math.min(1, g.stride / 5.3);
    for (const [leg, fall] of g.falls.entries())
      if (Math.floor(own.strides - fall) > Math.floor(was - fall)) this.beat(audio, hard * (leg > 1 ? 1 : 0.82), leg);
    // He blows once a stride, as his forefeet leave the ground.
    if (g.stride > 3.5 && Math.floor(own.strides - 0.75) > Math.floor(was - 0.75)) this.blow(audio, 0.035);
  }
  private beat(audio: BattleAudio, volume: number, leg: number) {
    const c = audio.context,
      s = c.createBufferSource(),
      gain = c.createGain();
    s.buffer = this.hooves![(leg + this.n++ * 3) % hoofRules.kinds];
    s.playbackRate.value = 0.94 + (this.n % 7) * 0.02;
    gain.gain.value = volume;
    s.connect(gain).connect(audio.bus);
    s.start();
    cleanup([s], [gain]);
  }
  private blow(audio: BattleAudio, volume: number, long = 0.16) {
    this.hiss(audio, null, volume, 700, 0.9, long);
  }
  private hiss(audio: BattleAudio, at: V3 | null, volume: number, freq: number, q: number, long: number, to = freq) {
    const c = audio.context,
      now = c.currentTime,
      s = c.createBufferSource(),
      band = c.createBiquadFilter(),
      gain = c.createGain(),
      { node, extra } = output(audio, at, 6);
    s.buffer = this.bed!.wind.buffer;
    band.type = "bandpass";
    band.frequency.setValueAtTime(freq, now);
    band.frequency.exponentialRampToValueAtTime(to, now + long);
    band.Q.value = q;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + long * 0.35);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + long);
    s.connect(band).connect(gain).connect(node);
    s.start(now, Math.random() * 2);
    s.stop(now + long + 0.02);
    cleanup([s], [band, gain, ...extra]);
  }
  /** The blade through the air. */
  swing(audio: BattleAudio) {
    if (audio.live && this.bed) this.hiss(audio, null, 0.5, 900, 1.6, 0.26, 3200);
  }
  event(audio: BattleAudio, e: Extract<Event, { type: "mission" }>, local: number) {
    if (!audio.live || !this.bed) return;
    if (e.phase === "ride") {
      if (e.news === "whistle") playWhistle(audio, null, 0.12);
      else if (e.news === "trot" || e.news === "canter") playWhistle(audio, null, 0.06, true);
      else if (e.news === "gallop") {
        audio.bugle("charge", 0.07);
        playChargeYell(audio, null, 8, 0.05);
      } else if (e.news === "over") playChargeYell(audio, null, 7, 0.05);
      return;
    }
    if (e.phase === "stand") {
      if (e.news === "hold" || e.news === "lit") playWhistle(audio, null, 0.1, true);
      else if (e.news === "broke") {
        audio.bugle("charge", 0.07);
        playChargeYell(audio, null, 8, 0.05);
      }
      return;
    }
    if (e.phase !== "horse") return;
    const mine = e.actor === local,
      at = mine ? null : e.at;
    if (e.news === "thrown") {
      this.hiss(audio, at, 0.5, 420, 0.7, 0.5, 160);
      if (mine) audio.bodyFall();
    } else if (e.news === "cut") this.hiss(audio, at, 0.6, 1900, 1.2, 0.12, 500);
    else if (e.news === "trod") {
      // Shoulder and hooves: a dull, heavy knock.
      this.hiss(audio, at, 1, 190, 0.9, 0.28, 70);
      this.hiss(audio, at, 0.35, 900, 0.8, 0.09, 300);
    } else if (e.news === "mount") this.blow(audio, 0.12, 0.5);
  }
  destroy() {
    if (!this.bed) return;
    this.bed.source.stop();
    this.bed.wind.stop();
    for (const n of Object.values(this.bed)) n.disconnect();
    this.bed = undefined;
  }
}
