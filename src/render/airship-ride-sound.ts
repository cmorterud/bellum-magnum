// The ride in to the airship as it sounds from the wing: the engine a few feet
// ahead, and the wind. It fades as the machine flies on without him.
import type { BattleAudio } from "../battle-audio";
import { machine, rideRules, rideTime } from "../missions/airship-ride";
import { diver } from "../missions/airship-crash";
import { diving } from "./airship-crash";
import type { RenderScene } from "./scene";

const rate = 22050;
/** Two seconds of a rotary engine and the wind in the wires; its ends meet. */
export function engineLoop(): Float32Array<ArrayBuffer> {
  const size = rate * 2,
    over = 2048,
    raw = new Float32Array(size + over);
  let low = 0,
    seed = 1917;
  for (let i = 0; i < raw.length; i++) {
    const t = i / rate;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    low += (seed / 2147483648 - 1 - low) * 0.12;
    // Nine cylinders, each firing a little unlike the next. Whole numbers of turns fit the loop.
    const turn = (t * 9.5) % 1,
      n = Math.floor(turn * 9),
      into = turn * 9 - n;
    const bang = Math.exp(-into * 5) * Math.sin(into * 21) * (0.8 + 0.2 * Math.sin(n * 2.4));
    raw[i] = bang * 0.55 + low * 0.9 + 0.12 * Math.sin(t * Math.PI * 2 * 85.5);
  }
  const out = raw.slice(0, size);
  for (let i = 0; i < over; i++) out[i] = (raw[i] * i + raw[size + i] * (over - i)) / over;
  return out;
}
/** How loud the machines are, 0 to 1, so many metres from the nearest. */
export const engineAt = (metres: number) => 1 / (1 + (metres / 11) ** 2);

interface Bed {
  gain: GainNode;
  source: AudioBufferSourceNode;
}
const beds = new WeakMap<BattleAudio, Bed>();
const made = engineLoop();
export function hearRide(audio: BattleAudio, g: RenderScene) {
  const m = g.mission,
    since = m?.tally.ride === undefined ? Infinity : rideTime(m, g.tick);
  const bed = beds.get(audio);
  // The one that comes down on her roars in the same way.
  const dive = diving(g);
  if (!audio.live || !m || since < 0 || (since > rideRules.gone && dive === undefined)) {
    if (bed) {
      bed.source.stop();
      beds.delete(audio);
    }
    return;
  }
  const c = audio.context;
  let on = bed;
  if (!on) {
    const buffer = c.createBuffer(1, made.length, rate),
      source = c.createBufferSource(),
      gain = c.createGain();
    buffer.copyToChannel(made, 0);
    source.buffer = buffer;
    source.loop = true;
    gain.gain.value = 0;
    source.connect(gain).connect(audio.bus);
    source.start();
    beds.set(audio, (on = { gain, source }));
  }
  const p = g.localPlayer;
  let near = Infinity;
  if (dive !== undefined) {
    const at = diver(dive);
    near = Math.hypot(at.x - p.x, at.y - p.y, at.z - p.z) * 0.35;
  } else
    for (let place = 0; place < 4; place++) {
      if (place >= Math.max(1, g.players.filter((q) => q.aloft).length) && place > 0) break;
      const at = machine(place, since);
      near = Math.min(near, Math.hypot(at.x - p.x, at.y - p.y, at.z - p.z));
    }
  on.gain.gain.setTargetAtTime(0.34 * engineAt(Math.max(0, near - 2)), c.currentTime, 0.12);
}
