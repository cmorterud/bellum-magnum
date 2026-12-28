// What the player hears of a round of his own striking home: cloth and body,
// dry and close, whatever the range. A head hit knocks, a man put down lands
// heavier. No voices: the struck man's cry is a recording's to give. Short, so
// the shot before it and the next one stay clear.
import type { BattleAudio } from "./battle-audio";
import type { HitGrade } from "./hit-beat";

export const hitSoundRules = {
  rate: 32000,
  seconds: 0.14,
  level: { hit: 0.24, head: 0.28, down: 0.33, kill: 0.36 } satisfies Record<HitGrade, number>,
};

/** One grade's sound, peak 0.9. */
export function hitSamples(grade: HitGrade): Float32Array<ArrayBuffer> {
  const { rate, seconds } = hitSoundRules,
    n = Math.round(rate * seconds),
    out = new Float32Array(n),
    heavy = grade === "down" || grade === "kill";
  let seed = 7919,
    low = 0,
    slow = 0;
  const noise = () => {
    seed = (seed * 48271) % 2147483647;
    return (seed / 2147483647) * 2 - 1;
  };
  // A one-pole low-pass at about 900 Hz keeps the slap of cloth without its hiss.
  const k = 1 - Math.exp((-2 * Math.PI * 900) / rate);
  const knock = { low: 0, band: 0, f: 2 * Math.sin((Math.PI * 1300) / rate), damp: 0.9 };
  let phase = 0,
    second = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate,
      white = noise();
    low += (white - low) * k;
    slow += (low - slow) * 0.04;
    const strike = Math.min(1, t / 0.0008);
    // The slap, the body under it, and a tick of attack small speakers can carry.
    let v = (low - slow) * 3.4 * Math.exp(-t / (heavy ? 0.022 : 0.014)) + white * 0.5 * Math.exp(-t / 0.0022);
    phase += (2 * Math.PI * ((heavy ? 72 : 105) + (heavy ? 110 : 120) * Math.exp(-t / 0.014))) / rate;
    v += Math.sin(phase) * (heavy ? 1.25 : 0.85) * Math.exp(-t / (heavy ? 0.045 : 0.026));
    // A knock of noise through a woody band. Clean notes here rang like a xylophone.
    knock.low += knock.f * knock.band;
    knock.band += knock.f * (white - knock.low - knock.damp * knock.band);
    if (grade === "head" || grade === "kill") v += (grade === "head" ? 0.8 : 0.45) * knock.band * Math.exp(-t / 0.009);
    if (heavy && t > 0.05) {
      // His weight going, a moment after.
      const u = t - 0.05;
      second += (2 * Math.PI * (60 + 50 * Math.exp(-u / 0.02))) / rate;
      v += Math.sin(second) * 0.6 * Math.min(1, u / 0.004) * Math.exp(-u / 0.03) + (low - slow) * 1.6 * Math.exp(-u / 0.025);
    }
    // Gone before the end, without a click.
    out[i] = Math.tanh(v * strike) * Math.min(1, (seconds - t) / 0.02);
  }
  const peak = out.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-6);
  return out.map((v) => (v * 0.9) / peak);
}

const buffers = new WeakMap<BaseAudioContext, Map<HitGrade, AudioBuffer>>();
let turn = 0;
/** Plays it at once, unpanned, on the battle's own bus. `weight`: HitBeat.weight. */
export function playHit(audio: BattleAudio, grade: HitGrade, weight = 1) {
  if (!audio.live) return;
  const c = audio.context;
  let kept = buffers.get(c);
  if (!kept) buffers.set(c, (kept = new Map()));
  let buffer = kept.get(grade);
  if (!buffer) {
    const data = hitSamples(grade);
    buffer = c.createBuffer(1, data.length, hitSoundRules.rate);
    buffer.copyToChannel(data, 0);
    kept.set(grade, buffer);
  }
  const source = c.createBufferSource(),
    gain = c.createGain();
  source.buffer = buffer;
  // Heavier is a little lower; no two in a burst are quite alike.
  source.playbackRate.value = (1.12 - 0.12 * weight) * [1, 1.05, 0.96, 1.02][turn++ % 4];
  gain.gain.value = hitSoundRules.level[grade] * (0.7 + 0.3 * weight);
  source.connect(gain).connect(audio.bus);
  source.onended = () => {
    source.disconnect();
    gain.disconnect();
  };
  source.start();
}
