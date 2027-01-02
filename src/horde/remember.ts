// Where the horde stood in the last second, so that a player's round meets
// them where his screen had them (src/lag-compensation.ts does it for soldiers).
import type { Game } from "../simulation";

const kept = 40;
interface Then {
  tick: number;
  who: Uint16Array;
  /** x, y and z by row. */
  at: Float32Array;
}
const past = new WeakMap<Game, Then[]>();

export function rememberHorde(g: Game) {
  const c = g.crowd;
  if (!c || (!g.viewLag.size && !g.hitHistory)) return;
  let list = past.get(g);
  if (!list) past.set(g, (list = []));
  const now = list.length < kept ? { tick: 0, who: new Uint16Array(c.most), at: new Float32Array(c.most * 3) } : list.shift()!;
  now.tick = g.tick;
  now.who.set(c.who);
  for (let i = 0; i < c.top; i++) {
    now.at[i * 3] = c.x[i];
    now.at[i * 3 + 1] = c.y[i];
    now.at[i * 3 + 2] = c.z[i];
  }
  list.push(now);
}
/** The tick nearest to this one that is remembered. */
export function remembered(g: Game, tick: number): Then | undefined {
  const list = past.get(g);
  if (!list?.length) return undefined;
  const at = Math.round(tick) - list[0].tick;
  return list[Math.max(0, Math.min(list.length - 1, at))];
}
