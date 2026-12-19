// The marksman's own breath in the sights (src/scope-steady.ts): a drawn
// breath when he holds it, a slow let-out, and a ragged gasp when he held it
// too long. Synthesized wordless breath like the rest of the battle audio.
import type { BattleAudio } from "./battle-audio";
import type { BreathCue } from "./scope-steady";
import { cleanup, output } from "./charge-audio";

function noise(c: BaseAudioContext, seconds: number) {
  const buffer = c.createBuffer(1, Math.ceil(c.sampleRate * seconds), c.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

// [start, length, band from Hz, band to Hz, level] per breath.
const shapes: Record<BreathCue, [number, number, number, number, number][]> = {
  // In through the nose, rising, then held.
  inhale: [[0, 0.42, 520, 1250, 0.05]],
  // Let out slow through the mouth, falling.
  exhale: [[0, 0.7, 900, 420, 0.04]],
  // Out hard, then two quick pulls of air.
  gasp: [
    [0, 0.32, 1000, 520, 0.075],
    [0.38, 0.2, 600, 1300, 0.06],
    [0.66, 0.24, 650, 1200, 0.055],
  ],
};

export function playScopeBreath(audio: BattleAudio, cue: BreathCue, volume = 1) {
  if (!audio.live) return;
  const c = audio.context,
    now = c.currentTime + 0.005;
  const { node, extra } = output(audio, null, 1);
  const sources: AudioScheduledSourceNode[] = [],
    nodes: AudioNode[] = [...extra];
  for (const [at, length, from, to, level] of shapes[cue]) {
    const air = c.createBufferSource(),
      band = c.createBiquadFilter(),
      env = c.createGain(),
      when = now + at;
    air.buffer = noise(c, length);
    band.type = "bandpass";
    band.Q.value = 1.4;
    band.frequency.setValueAtTime(from, when);
    band.frequency.exponentialRampToValueAtTime(to, when + length);
    env.gain.setValueAtTime(0.0001, when);
    env.gain.exponentialRampToValueAtTime(level * volume, when + length * (cue === "inhale" ? 0.6 : 0.25));
    env.gain.exponentialRampToValueAtTime(0.0001, when + length);
    air.connect(band).connect(env).connect(node);
    air.start(when);
    sources.push(air);
    nodes.push(band, env);
  }
  cleanup(sources, nodes);
}
