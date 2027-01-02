import type { Vec } from "../engine/vec";
import type { Game } from "../simulation";

/** The middle of those nearest the line: what an aeroplane flies round (src/gunner-turn.ts). */
export function hordeMiddle(g: Game): Vec | undefined {
  const c = g.crowd;
  if (!c?.up) return undefined;
  const line = g.map.horde!.lines[g.horde!.line];
  let n = 0,
    x = 0,
    z = 0;
  for (let i = 0; i < c.top; i++) {
    if (!c.state[i]) continue;
    const w = 1 / (10 + Math.hypot(c.x[i] - line.x, c.z[i] - line.z));
    n += w;
    x += c.x[i] * w;
    z += c.z[i] * w;
  }
  return { x: x / n, z: z / n };
}
