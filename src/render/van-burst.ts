// Railhead's powder vans going up (src/moments.ts, MomentPlan "burst"): the van
// whose fuse was lit, the shells across the yard a beat later, then the other
// van. What is left smokes until the battle is over. The wagons themselves are
// src/render/rolling-stock.ts.
import { groundHeight } from "../map";
import { momentLands } from "../moments";
import { rollingAt } from "../rolling-stock";
import type { Renderer } from "../rendering";
import type { RenderScene } from "./scene";

// Seconds after the first van that the shells between go, and the other van.
const between = 0.12,
  other = 0.26,
  smokeEvery = 0.5;
const drawn = new WeakMap<Renderer, { at: number; seconds: number; smoked: number }>();

export function drawVanBurst(self: Renderer, g: RenderScene, tick: number) {
  const m = g.moment!,
    plan = self.map.moment!,
    { a, b } = plan.danger;
  if (m.stage === "ready") return void drawn.delete(self);
  const carried = (at: { x: number; z: number }, id: string | undefined) => {
    const track = self.map.rollingStock?.find((t) => t.id === id),
      z = at.z + (track ? rollingAt(track, tick).offset : 0);
    return { x: at.x, y: groundHeight(at.x, z, self.map), z };
  };
  const vans = [carried(a, plan.rides?.blue), carried(b, plan.rides?.red)];
  if (m.team === "red") vans.reverse();
  const core = self.battle().core,
    seconds = (tick - m.at) / 30;
  let state = drawn.get(self);
  if (state?.at !== m.at) drawn.set(self, (state = { at: m.at, seconds: seconds > 2 ? seconds : -Infinity, smoked: 0 }));
  const from = state.seconds,
    passes = (when: number) => from < when && seconds >= when;
  state.seconds = seconds;
  if (seconds < 0) return;
  for (const [i, van] of vans.entries()) {
    if (!passes(i * other)) continue;
    core.blast({ ...van, y: van.y + 1.2 }, "heavy", 61 + i, 1.15);
    core.stoneDust(van, 4, 71 + i);
    core.shake(van, 1, 3);
    self.debris.spawn({ ...van, y: van.y + 1.6 }, "wood", 16, 81 + i, { scale: 1.8, speed: 1.9, lift: 1.6 });
  }
  if (passes(between)) core.blast({ ...plan.middle }, "field", 65, 1);
  if (tick < momentLands(plan, m) || seconds - state.smoked < smokeEvery) return;
  state.smoked = seconds;
  for (const [i, van] of vans.entries()) core.smoulder({ ...van, y: van.y + 0.2 }, Math.floor(tick) * 7 + i);
}
