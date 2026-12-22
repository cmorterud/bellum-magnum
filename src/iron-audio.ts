// The iron trooper's noise: the clank of plate at every stride, the ring of a
// round it stops, and the clatter as it falls away. Synthesized like the rest.
import type { BattleAudio } from "./battle-audio";
import { cleanup, output } from "./charge-audio";
import type { V3 } from "./engine/vec";

// Struck steel: a few partials that don't belong to one another, dying at their own pace.
function strike(audio: BattleAudio, at: V3 | null, base: number, volume: number, seconds: number, delay = 0) {
  const c = audio.context,
    now = c.currentTime + 0.005 + delay;
  const { node, extra } = output(audio, at, 12);
  const sources: OscillatorNode[] = [],
    gains: GainNode[] = [];
  for (const [ratio, level, life] of [
    [1, 1, 1],
    [2.32, 0.6, 0.65],
    [3.87, 0.4, 0.4],
    [6.1, 0.25, 0.2],
  ]) {
    const tone = c.createOscillator(),
      gain = c.createGain();
    tone.type = "triangle";
    tone.frequency.value = base * ratio;
    gain.gain.setValueAtTime(volume * level, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds * life);
    tone.connect(gain).connect(node);
    tone.start(now);
    tone.stop(now + seconds * life + 0.02);
    sources.push(tone);
    gains.push(gain);
  }
  cleanup(sources, [...gains, ...extra]);
}

export function playPlate(audio: BattleAudio, at: V3 | null, phase: "up" | "hit" | "broken" | "down") {
  if (!audio.live) return;
  if (phase === "hit") return strike(audio, at, 620 + Math.random() * 160, 0.05, 0.28);
  if (phase === "up") {
    strike(audio, at, 210, 0.07, 0.5);
    return strike(audio, at, 290, 0.06, 0.45, 0.28);
  }
  for (const [i, base] of [240, 330, 190, 410].entries()) strike(audio, at, base, 0.09 - i * 0.012, 0.6, i * 0.09);
}
export function playIronStep(audio: BattleAudio, at: V3 | null, left: boolean) {
  if (audio.live) strike(audio, at, left ? 170 : 196, at ? 0.075 : 0.03, 0.2);
}
