// What the horde sounds like: the ground shaking under hundreds of feet, louder
// the more of them there are and the nearer, and throats in it. The throats
// are the game's recordings of real men (src/voice-bank.ts) played slow and
// low: no voice is made by a computer, and none says a word.
import { dead } from "./crowd";
import type { V3 } from "../engine/vec";
import type { VoiceCall } from "../voice-bank";
import type { VoiceSound } from "../voice-takes";

export const hordeSoundRules = {
  // Metres within which their feet are heard, and how many near ones make it as loud as it gets.
  feet: 70,
  loud: 70,
  level: 0.34,
  // Seconds between throats: few far off, many at the wire.
  throats: [1.6, 0.16],
  near: 34,
  deep: [0.5, 0.72],
  // Whose voice it is: past any soldier's id.
  actor: 3000,
};
type Where = Record<"state" | "x" | "y" | "z", ArrayLike<number>> & { top: number };

/** How much of a horde is upon him: each counts by how near he is, 0 to 1 in all. */
export function hordeNearness(c: Where, ear: { x: number; z: number }) {
  let sum = 0;
  for (let i = 0; i < c.top; i++) {
    if (!c.state[i]) continue;
    const d = Math.hypot(c.x[i] - ear.x, c.z[i] - ear.z);
    if (d < hordeSoundRules.feet) sum += (1 - d / hordeSoundRules.feet) ** 1.5;
  }
  return Math.min(1, sum / hordeSoundRules.loud);
}

/** One of them near him to be heard now, the nearer the likelier. */
export function throat(c: Where, ear: { x: number; z: number }, random: () => number): VoiceCall | undefined {
  let best = -1,
    far = Infinity;
  // Of a few picked at random, the nearest.
  for (let k = 0; k < 7; k++) {
    const i = Math.floor(random() * c.top);
    if (!c.state[i]) continue;
    const d = Math.hypot(c.x[i] - ear.x, c.z[i] - ear.z);
    if (d < far) {
      far = d;
      best = i;
    }
  }
  if (best < 0 || far > 90) return undefined;
  const at: V3 = { x: c.x[best], y: c.y[best] + 1.5, z: c.z[best] },
    claws = c.state[best] === dead.claw,
    r = random(),
    sound: VoiceSound = claws ? (r < 0.5 ? "heave" : "shout") : far < 18 ? (r < 0.5 ? "groan" : "shout") : r < 0.55 ? "groan" : "charge",
    [low, high] = hordeSoundRules.deep;
  return {
    sound,
    actor: hordeSoundRules.actor + best,
    at,
    volume: 0.55 + 0.35 * random(),
    distance: far,
    deep: low + (high - low) * random(),
  };
}

/** Their feet: a low rumble that never stops, its loudness set as they come and go. */
export class HordeFeet {
  private readonly level: GainNode;
  private readonly source: AudioBufferSourceNode;
  private readonly nodes: AudioNode[];
  private nextThroat = 0;
  constructor(
    private readonly context: BaseAudioContext,
    out: AudioNode,
    noise: AudioBuffer,
  ) {
    const c = context;
    this.source = c.createBufferSource();
    this.source.buffer = noise;
    this.source.loop = true;
    this.source.playbackRate.value = 0.4;
    const low = c.createBiquadFilter(),
      mud = c.createBiquadFilter(),
      mudLevel = c.createGain(),
      beat = c.createGain(),
      swell = c.createOscillator(),
      depth = c.createGain();
    low.type = "lowpass";
    low.frequency.value = 130;
    low.Q.value = 0.8;
    // The slap of feet in mud over the rumble.
    mud.type = "bandpass";
    mud.frequency.value = 620;
    mud.Q.value = 0.7;
    mudLevel.gain.value = 0.12;
    // Many feet are no steady hiss: it beats, as fast as they run.
    swell.type = "triangle";
    swell.frequency.value = 5.3;
    depth.gain.value = 0.32;
    beat.gain.value = 0.68;
    swell.connect(depth).connect(beat.gain);
    this.level = c.createGain();
    this.level.gain.value = 0;
    this.source.connect(low).connect(beat);
    this.source.connect(mud).connect(mudLevel).connect(beat);
    beat.connect(this.level).connect(out);
    this.source.start();
    swell.start();
    this.nodes = [this.source, low, mud, mudLevel, beat, swell, depth, this.level];
  }
  /** A few times a second. */
  step(c: Where | undefined, ear: { x: number; z: number }, say: (call: VoiceCall) => void, random: () => number = Math.random) {
    const near = c ? hordeNearness(c, ear) : 0,
      now = this.context.currentTime;
    this.level.gain.setTargetAtTime(hordeSoundRules.level * near ** 0.7, now, 0.35);
    if (!c?.top || now < this.nextThroat) return;
    const [slow, fast] = hordeSoundRules.throats;
    this.nextThroat = now + (slow + (fast - slow) * Math.min(1, near * 1.6)) * (0.6 + 0.8 * random());
    const call = throat(c, ear, random);
    if (call) say(call);
  }
  hush() {
    this.level.gain.setTargetAtTime(0, this.context.currentTime, 0.2);
  }
  stop() {
    this.source.stop();
    for (const n of this.nodes) n.disconnect();
  }
}
