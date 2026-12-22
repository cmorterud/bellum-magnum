// The hip-fire ring: a thin circle around the crosshair that shows, in first
// person, the cone a shot fired now lands inside (src/hip-fire.ts). It opens
// while the player moves, tightens when they crouch, closes as the sights come
// up and is gone once they are up. The scope hides it with the rest of the HUD.
import { maskProgress } from "./gas";
import { hipSpread, maskBlocksAim } from "./hip-fire";
import { firstPersonView, sighted } from "./player-view";
import type { Soldier } from "./sim-types";
import { equippedStats } from "./weapons";
import type { Brace } from "./lmg-rules";

// Below this radius in pixels the ring would sit inside the crosshair glyph.
export const ringMinRadius = 9;

// Screen radius of a cone with this half-angle, for a camera whose vertical
// field of view is fovDegrees and a view this many pixels tall.
export function coneRadius(halfAngle: number, fovDegrees: number, viewHeight: number) {
  return ((Math.tan(halfAngle) / Math.tan((fovDegrees * Math.PI) / 360)) * viewHeight) / 2;
}

// The ring's radius in pixels, or 0 when it should not show. A light machine
// gun keeps its ring with the sights up, since it still wanders until it is
// braced (src/lmg-handling.ts); `brace` says whether it is.
export function spreadRingRadius(
  p: Soldier,
  tick: number,
  fovDegrees: number,
  viewHeight: number,
  playerControlled = p.id === 0,
  brace?: Brace,
) {
  // A shotgun's ring stays too: it shows where the pellets spread.
  const lmg = p.weapon === "machineGun" || p.weapon === "shotgun";
  if (
    !firstPersonView(p, playerControlled) ||
    (!lmg && sighted(p, tick, playerControlled)) ||
    maskBlocksAim(p) ||
    maskProgress(p, tick) > 0
  )
    return 0;
  const radius = coneRadius(hipSpread(p, tick, brace) + (equippedStats(p)?.spread ?? 0), fovDegrees, viewHeight);
  return radius >= ringMinRadius ? radius : 0;
}
