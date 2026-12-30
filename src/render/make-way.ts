// Men walk through one another in the game, or a full trench would be a cork. From behind his own eyes a
// player then saw the inside of a comrade's head (Cody, 2026-12-29). So a comrade is drawn stepping aside
// as the player comes up to him, and back once he is by. Drawn only: he stands where he stood.
import { firstPersonView } from "../player-view";
import type { Renderer } from "../rendering";
import type { Soldier } from "../sim-types";
import type { RenderScene } from "./scene";

export const wayRules = {
  /** Metres kept between the player's eye and the middle of a comrade as they pass. */
  berth: 0.62,
  /** Metres before and behind the player over which he steps aside and back. */
  reach: 1.5,
  /** Metres past the player's middle before he goes round to the other side of him. */
  change: 0.3,
  /** How fast he settles on his place, per second. */
  pace: 12,
};

/** `side` is the hand he has gone to, 1 for the player's right; `by` how far he has stepped. */
export interface StepAside {
  side: number;
  by: number;
}

/** Moves a comrade `ahead` of the player and `right` of his line on by `dt` seconds. */
export function stepAside(s: StepAside, ahead: number, right: number, dt: number) {
  const near = Math.min(1, Math.abs(ahead) / wayRules.reach);
  if (near >= 1 || Math.abs(right) > wayRules.reach) s.side = right < 0 ? -1 : 1;
  else if (right * s.side < -wayRules.change) s.side = -s.side;
  const berth = wayRules.berth * (1 - near * near) ** 2,
    want = s.side * Math.max(0, berth - right * s.side);
  s.by += (want - s.by) * (1 - Math.exp(-wayRules.pace * dt));
  if (Math.abs(s.by) < 0.002 && !want) s.by = 0;
  return s.by;
}

/** Whether he can: a man on his feet with nothing holding him to his place. */
export const canStepAside = (p: Soldier) =>
  p.hp > 0 &&
  !p.downed &&
  !p.prone &&
  !p.mantle &&
  !p.horse &&
  !p.aloft &&
  !p.slide &&
  p.tank === undefined &&
  p.sidecar === undefined &&
  p.mountedGun === undefined &&
  p.chute === undefined;

const asides = new WeakMap<Renderer, Map<number, StepAside>>();
/** Where a comrade standing at `at` is drawn, for a player who looks out of his own eyes. */
export function makeWay(self: Renderer, g: RenderScene, own: Soldier, q: Soldier, at: { x: number; z: number }, dt: number) {
  let all = asides.get(self);
  if (!all) asides.set(self, (all = new Map()));
  const eye = self.people[own.id].getPosition(),
    dx = at.x - eye.x,
    dz = at.z - eye.z,
    near = Math.abs(dx) < wayRules.reach && Math.abs(dz) < wayRules.reach;
  let s = all.get(q.id);
  if (!s && !near) return at;
  if (q.team !== own.team || g.phase !== "playing" || !canStepAside(q) || !canStepAside(own) || !firstPersonView(own, true)) {
    all.delete(q.id);
    return at;
  }
  const sin = Math.sin(own.yaw),
    cos = Math.cos(own.yaw),
    right = dx * cos + dz * sin;
  if (!s) all.set(q.id, (s = { side: right < 0 ? -1 : 1, by: 0 }));
  const by = stepAside(s, dx * sin - dz * cos, right, dt);
  if (!by && !near) all.delete(q.id);
  return { x: at.x + cos * by, z: at.z + sin * by };
}
