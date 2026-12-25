// The sound of an airship burning: one deep roar that swells as the fire comes
// up behind you, a crackle over it, and the air going past a man who has jumped.
// Made here like the rest of the battle's sound; nothing is recorded.
import type { BattleAudio } from "../battle-audio";
import { cordPulled, fallSpeed, fireBehind, fireLine } from "../missions/airship-fire";
import type { RenderScene } from "./scene";

const rate = 22050,
  seconds = 4;
export const roarRules = {
  // Metres at which the roar is half as loud as with the fire at your back.
  half: 14,
  loudest: 0.5,
  // Metres a second at which the air past you is loudest.
  rush: 17,
};
/** A loop of fire: a low, uneven roar with cracks in it. Its ends meet, so it has no tick. */
export function fireLoop(): { roar: Float32Array<ArrayBuffer>; air: Float32Array<ArrayBuffer> } {
  const size = rate * seconds,
    over = Math.floor(rate / 4),
    roar = new Float32Array(size + over),
    air = new Float32Array(size + over);
  let low = 0,
    mid = 0,
    crack = 0,
    seed = 1916;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < roar.length; i++) {
    const t = i / rate,
      n = random() * 2 - 1;
    low += (n - low) * 0.035;
    mid += (n - mid) * 0.22;
    if (random() > 0.9994) crack = 1;
    crack *= 0.985;
    const gust = 0.7 + 0.2 * Math.sin(t * Math.PI * 3) + 0.1 * Math.sin(t * Math.PI * 11);
    roar[i] = low * 3.2 * gust + n * crack * 0.5;
    air[i] = mid * 1.3;
  }
  const joined = (from: Float32Array) => {
    const out = from.slice(0, size);
    for (let i = 0; i < over; i++) out[i] = (from[i] * i + from[size + i] * (over - i)) / over;
    return out;
  };
  return { roar: joined(roar), air: joined(air) };
}
/** How loud the fire is, 0 to 1, that many metres off. */
export const roarAt = (metres: number) => 1 / (1 + (Math.max(0, metres) / roarRules.half) ** 2);

interface Bed {
  roar: GainNode;
  tone: BiquadFilterNode;
  air: GainNode;
}
const beds = new WeakMap<BattleAudio, Bed>();
// Worked out as the battlefield loads, never in the middle of a run.
const made = fireLoop();

function lay(audio: BattleAudio): Bed {
  const c = audio.context,
    loop = (data: Float32Array<ArrayBuffer>) => {
      const buffer = c.createBuffer(1, data.length, rate),
        source = c.createBufferSource();
      buffer.copyToChannel(data, 0);
      source.buffer = buffer;
      source.loop = true;
      source.start();
      return source;
    },
    roar = c.createGain(),
    air = c.createGain(),
    tone = c.createBiquadFilter();
  roar.gain.value = air.gain.value = 0;
  tone.type = "lowpass";
  tone.frequency.value = 500;
  loop(made.roar).connect(tone).connect(roar).connect(audio.bus);
  loop(made.air).connect(air).connect(audio.bus);
  return { roar, tone, air };
}
/** Once a frame on her map: sets the roar by how near the fire is, and the rush of air by how fast he falls. */
export function hearFire(audio: BattleAudio, g: RenderScene) {
  const m = g.mission,
    burning = !!m && fireLine(m).way !== 0;
  let bed = beds.get(audio);
  if (!audio.live || (!bed && !burning)) return;
  if (!bed) beds.set(audio, (bed = lay(audio)));
  const p = g.localPlayer,
    t = audio.context.currentTime,
    jumped = p.chute,
    pulled = cordPulled(m, p.id);
  // Off her, he hears both halves going down beside him, fainter as they draw away.
  const near = !burning ? 0 : jumped !== undefined ? 0.45 * Math.max(0, 1 - (g.tick - m.since) / 600) : roarAt(fireBehind(m, p));
  bed.roar.gain.setTargetAtTime(roarRules.loudest * near, t, 0.25);
  bed.tone.frequency.setTargetAtTime(280 + 3600 * near * near, t, 0.25);
  const fall = jumped === undefined ? 0 : fallSpeed((g.tick - jumped) / 30, pulled === undefined ? undefined : (g.tick - pulled) / 30),
    rush = burning ? fall / roarRules.rush : 0;
  bed.air.gain.setTargetAtTime(0.4 * rush * rush, t, 0.15);
}
