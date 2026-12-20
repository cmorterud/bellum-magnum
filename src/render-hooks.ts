// The game rules the renderer asks about (src/render/scene.ts RenderHooks),
// answered for a running Game. Kept per game object, so `game.drawRules` is
// built once.
import { flagContains } from "./domination";
import { mountedGun } from "./emplacements";
import { lungeTarget } from "./melee";
import { mortarAim, mortarTargetBlocked } from "./mortar";
import type { RenderHooks } from "./render/scene";
import { rideOf } from "./sidecar";
import type { Game } from "./simulation";
import { crewTank } from "./tanks";

const built = new WeakMap<Game, RenderHooks>();
export function renderHooks(g: Game): RenderHooks {
  let hooks = built.get(g);
  if (hooks) return hooks;
  hooks = {
    mountedGun: (p) => mountedGun(g, p),
    crewTank: (p) => crewTank(g, p),
    rideOf: (p) => rideOf(g, p),
    lunges: (p) => !!lungeTarget(g, g.players[p.id] ?? p),
    flagContains: (point, s) => flagContains(g, point, s),
    mortarAim: (gun) => mortarAim(g, gun),
    mortarTargetBlocked: (at) => mortarTargetBlocked(g, at),
    batteryShots: (plan) => plan.update(g),
  };
  built.set(g, hooks);
  return hooks;
}
