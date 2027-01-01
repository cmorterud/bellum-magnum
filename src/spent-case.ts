// When a spent case leaves the gun. A gun that loads itself throws it out with
// the shot; a bolt-action rifle and a pump shotgun keep it in the chamber
// until the man draws the bolt, or the pump, back.
import { reloadMotion } from "./soldier-presentation";
import { weaponProfile, type WeaponKind } from "./weapons";

/** Whether the case stays in the gun after the shot, until the man works the action. */
export const keepsCase = (weapon: WeaponKind | undefined, mounted = false) =>
  !mounted && (weapon === "serviceRifle" || weapon === "shotgun");

type Shooter = { weapon: WeaponKind; weaponId?: string; reloadAt: number; ammo?: number };
/**
 * Whether the action has come far enough back to throw out the case of a round
 * fired at `firedAt`: the same moments as the hand is seen at (boltMotion in
 * src/weapons.ts). True for good from then on, so a long frame never skips it.
 */
export function actionOpened(p: Shooter, firedAt: number, tick: number) {
  // A man who reloads straight after his shot draws the bolt for that instead.
  const loading = p.weapon === "serviceRifle" ? reloadMotion(p, tick) : null;
  if (loading) return loading.progress >= (loading.plan?.boltOpen[1] ?? 0.2) * 0.9;
  return ((tick - firedAt) / weaponProfile(p).shotTicks) * 36 >= (p.weapon === "shotgun" ? 13 : 15);
}
