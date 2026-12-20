import type { Game } from "./simulation";
import type { Soldier } from "./sim-types";
import { angleDelta, seededSample, trackTarget } from "./ai/senses";
import { senses } from "./bot-aim";
import { gasRules, masked } from "./gas";
import { botSightsReady } from "./hip-fire";
import { markedFor } from "./soldier-classes";

export { type Awareness, angleDelta, freshAwareness, turnToward } from "./ai/senses";

export const awarenessSample = (p: Soldier, tick: number, salt: number) => seededSample(p.id, tick, salt);
export function canNotice(g: Game, p: Soldier, q: Soldier) {
  if (!g.botSettings.awareness) return true;
  const distance = Math.hypot(q.x - p.x, q.z - p.z);
  const angle = Math.abs(angleDelta(p.yaw, Math.atan2(q.x - p.x, p.z - q.z)));
  // A close silhouette or recent nearby gunshot can draw attention outside the
  // forward view. A gas mask's eyepieces narrow that view.
  // How wide he looks and how far a shot turns his head come from his
  // side's level (BotSettings.view, shotNotice).
  const sense = senses(g, p);
  return (
    distance < 7 ||
    // A sniper on his side marked this man (src/soldier-classes.ts).
    markedFor(q, p.team, g.tick) ||
    angle < (masked(p, g.tick) ? Math.min(gasRules.maskedView, sense.view) : sense.view) ||
    (g.tick - q.lastShotAt < 20 && distance < sense.shotNotice)
  );
}
export function observeTarget(g: Game, p: Soldier, q: Soldier, aimY: number) {
  trackTarget(p.awareness, g.tick, q.x, aimY, q.z);
}
export function semiAutoIntent(g: Game, p: Soldier) {
  if (
    p.triggerHeld ||
    g.tick < p.nextShot ||
    g.tick < p.awareness.nextTrigger ||
    p.reloadAt ||
    p.ammo <= 0 ||
    p.mantle ||
    g.tick < p.throwUntil ||
    // Squeeze off the shot once the sights are up, not on the way.
    !botSightsReady(p, g.tick)
  )
    return false;
  const a = p.awareness;
  a.stringShots++;
  if (p.weapon === "machineGun") {
    const pause = a.stringShots >= 4 + Math.floor(awarenessSample(p, p.spottedAt, 311) * 3);
    a.nextTrigger = g.tick + (pause ? 45 + Math.floor(awarenessSample(p, g.tick, 313) * 46) : 3) + Math.floor(p.suppression * 10);
    if (pause) a.stringShots = 0;
    return true;
  }
  const pause = a.stringShots >= 2 + Math.floor(awarenessSample(p, p.spottedAt, 311) * 2);
  a.nextTrigger =
    g.tick +
    (pause ? 20 + Math.floor(awarenessSample(p, g.tick, 313) * 26) : 7 + Math.floor(awarenessSample(p, g.tick, 317) * 9)) +
    Math.floor(p.suppression * 10);
  if (pause) a.stringShots = 0;
  return true;
}
