// Tank engines and tracks, synthesized: the slow beat of a big six-cylinder
// petrol engine (a sawtooth at its firing rate over a square an octave
// down), a mechanical clatter of tappets and gears, a faint gear whine, and
// the clank of track shoes coming round the sprocket at a rate set by the
// speed. Placed in the world with a panner; the commander's own tank is
// heard close, from inside the hull. Pure numbers are in tankEngineVoice so
// tests can check them without an AudioContext.
import { tankRules, type Tank } from "./tanks";
import { trackPitch } from "./tank-geometry";
import type { V3 } from "./engine/vec";

export interface EngineVoice {
  // Firing beat in Hz, gain 0..1, clank rate in Hz, clatter brightness.
  beat: number;
  level: number;
  clank: number;
  clatter: number;
  whine: number;
}

// What one tank sounds like from a listener, or undefined out of earshot.
export function tankEngineVoice(
  t: Pick<Tank, "x" | "y" | "z" | "speed" | "effort" | "state">,
  ear: V3,
  own: boolean,
): EngineVoice | undefined {
  if (t.state === "wreck") return undefined;
  const distance = Math.hypot(t.x - ear.x, t.y - ear.y, t.z - ear.z);
  if (!own && distance > 160) return undefined;
  const load = Math.max(0, Math.min(1, t.effort ?? 0)),
    running = t.state !== "stalled";
  if (!running) return undefined;
  const speed = Math.abs(t.speed) / tankRules.maxSpeed;
  // About 500 rpm at idle to 1000 flat out: three firings a turn.
  const beat = 24 + 26 * Math.max(load, speed * 0.9) + (t.state === "freeing" ? 6 : 0);
  const near = own ? 1 : Math.min(1, 9 / Math.max(9, distance)) ** 1.15;
  return {
    beat,
    level: near * (0.55 + 0.45 * load),
    clank: Math.abs(t.speed) / trackPitch / 2 + (t.state === "freeing" ? 2.5 : 0),
    clatter: 600 + 900 * load,
    whine: 160 + 220 * speed,
  };
}

interface Bed {
  panner: PannerNode;
  gain: GainNode;
  fire: OscillatorNode;
  sub: OscillatorNode;
  beatAm: GainNode;
  beatLfo: OscillatorNode;
  clatter: BiquadFilterNode;
  clank: GainNode;
  clankLfo: OscillatorNode;
  whine: OscillatorNode;
  whineGain: GainNode;
  id?: number;
}

export class TankAudio {
  private beds: Bed[] = [];
  constructor(
    private context: AudioContext,
    private bus: AudioNode,
    private noise: AudioBuffer,
  ) {}

  private bed(): Bed {
    const c = this.context,
      t = c.currentTime;
    const panner = c.createPanner();
    panner.panningModel = "HRTF";
    panner.distanceModel = "linear";
    panner.refDistance = 1;
    panner.maxDistance = 10000;
    panner.rolloffFactor = 0;
    const gain = c.createGain();
    gain.gain.value = 0;
    // The engine: firing sawtooth and its sub, low-passed, beating.
    const body = c.createBiquadFilter();
    body.type = "lowpass";
    body.frequency.value = 340;
    body.Q.value = 1.4;
    const fire = c.createOscillator(),
      sub = c.createOscillator();
    fire.type = "sawtooth";
    sub.type = "square";
    const subGain = c.createGain();
    subGain.gain.value = 0.55;
    fire.connect(body);
    sub.connect(subGain).connect(body);
    const beatAm = c.createGain();
    beatAm.gain.value = 0.7;
    const beatLfo = c.createOscillator(),
      beatDepth = c.createGain();
    beatLfo.type = "triangle";
    beatDepth.gain.value = 0.3;
    beatLfo.connect(beatDepth).connect(beatAm.gain);
    body.connect(beatAm).connect(gain);
    // Clatter: tappets and gears, band-passed noise.
    const noise = c.createBufferSource();
    noise.buffer = this.noise;
    noise.loop = true;
    const clatter = c.createBiquadFilter();
    clatter.type = "bandpass";
    clatter.Q.value = 1.6;
    const clatterGain = c.createGain();
    clatterGain.gain.value = 0.22;
    noise.connect(clatter).connect(clatterGain).connect(beatAm);
    // Track clank: high-passed noise gated by a square at the shoe rate.
    const clankNoise = c.createBufferSource();
    clankNoise.buffer = this.noise;
    clankNoise.loop = true;
    const clankFilter = c.createBiquadFilter();
    clankFilter.type = "bandpass";
    clankFilter.frequency.value = 1900;
    clankFilter.Q.value = 2.2;
    const clank = c.createGain();
    clank.gain.value = 0;
    const clankLfo = c.createOscillator(),
      clankDepth = c.createGain();
    clankLfo.type = "square";
    clankDepth.gain.value = 0;
    clankLfo.connect(clankDepth).connect(clank.gain);
    clankNoise.connect(clankFilter).connect(clank).connect(gain);
    // Gear whine.
    const whine = c.createOscillator(),
      whineGain = c.createGain();
    whine.type = "sine";
    whineGain.gain.value = 0;
    whine.connect(whineGain).connect(gain);
    gain.connect(panner).connect(this.bus);
    for (const o of [fire, sub, beatLfo, clankLfo, whine]) o.start(t);
    noise.start(t, Math.random() * 7);
    clankNoise.start(t, Math.random() * 7);
    const bed: Bed = { panner, gain, fire, sub, beatAm, beatLfo, clatter, clank, clankLfo, whine, whineGain };
    (bed as Bed & { clankDepth: GainNode }).clankDepth = clankDepth;
    return bed;
  }

  // Each frame: the tanks within earshot, nearest first. Two beds at most.
  update(voices: { id: number; at: V3; voice: EngineVoice; own: boolean }[], running: boolean) {
    const c = this.context,
      t = c.currentTime;
    const chosen = running ? voices.slice(0, 2) : [];
    while (this.beds.length < chosen.length) this.beds.push(this.bed());
    // Keep a tank on the bed it already has, so the sound does not jump.
    const free = this.beds.filter((b) => !chosen.some((v) => v.id === b.id));
    for (const v of chosen) {
      const bed = this.beds.find((b) => b.id === v.id) ?? free.shift();
      if (!bed) continue;
      bed.id = v.id;
      const { voice } = v;
      bed.panner.positionX.setTargetAtTime(v.at.x, t, 0.05);
      bed.panner.positionY.setTargetAtTime(v.at.y, t, 0.05);
      bed.panner.positionZ.setTargetAtTime(v.at.z, t, 0.05);
      // Inside the hull the engine is all around you: less panning, more body.
      bed.panner.panningModel = v.own ? "equalpower" : "HRTF";
      bed.gain.gain.setTargetAtTime(voice.level * (v.own ? 0.16 : 0.2), t, 0.15);
      bed.fire.frequency.setTargetAtTime(voice.beat, t, 0.25);
      bed.sub.frequency.setTargetAtTime(voice.beat / 2, t, 0.25);
      bed.beatLfo.frequency.setTargetAtTime(voice.beat / 3, t, 0.25);
      bed.clatter.frequency.setTargetAtTime(voice.clatter, t, 0.3);
      bed.clankLfo.frequency.setTargetAtTime(Math.max(0.1, voice.clank), t, 0.2);
      const depth = Math.min(1, voice.clank / 3) * 0.5;
      (bed as Bed & { clankDepth: GainNode }).clankDepth.gain.setTargetAtTime(depth, t, 0.2);
      bed.clank.gain.setTargetAtTime(depth, t, 0.2);
      bed.whine.frequency.setTargetAtTime(voice.whine, t, 0.3);
      bed.whineGain.gain.setTargetAtTime(0.025 * Math.min(1, voice.clank / 2), t, 0.3);
    }
    for (const bed of free) {
      bed.id = undefined;
      bed.gain.gain.setTargetAtTime(0, t, 0.3);
    }
  }

  silence() {
    const t = this.context.currentTime;
    for (const bed of this.beds) {
      bed.id = undefined;
      bed.gain.gain.setValueAtTime(0, t);
    }
  }
}
