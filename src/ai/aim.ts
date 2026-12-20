// How a bot's aim wanders: a smooth, repeatable drift round the true aim
// point, a new random offset each second blended into the next, different
// for every soldier. Scale it by the spread the game allows (weapon, bloom,
// shell shock) to get the aim error in radians.
import { ticksPerSecond } from "../engine/tick";
import { smooth } from "../engine/vec";

function offset(id: number, index: number) {
  let seed = (Math.imul(index + 1, 374761393) + Math.imul(id + 1, 668265263)) >>> 0;
  seed = Math.imul(seed ^ (seed >>> 13), 1274126177) >>> 0;
  const angle = (seed / 4294967296) * Math.PI * 2;
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  const radius = Math.sqrt(seed / 4294967296);
  return { yaw: Math.cos(angle) * radius, pitch: Math.sin(angle) * radius };
}

/** Soldier `id`'s aim drift at `tick`, within the unit circle. */
export function aimWander(id: number, tick: number) {
  const time = (tick + id * 7) / ticksPerSecond;
  const index = Math.floor(time);
  const blend = smooth(time - index);
  const a = offset(id, index),
    b = offset(id, index + 1);
  return { yaw: a.yaw + (b.yaw - a.yaw) * blend, pitch: a.pitch + (b.pitch - a.pitch) * blend };
}
