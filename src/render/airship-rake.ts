// The next airship's gunners finding the control car (src/missions/airship-wheel.ts):
// their tracer across the gap between the two, the glass and splinters it
// knocks out of the car, and the gun heard over there.
import * as pc from "playcanvas";
import type { BattleAudio } from "../battle-audio";
import type { V3 } from "../engine/vec";
import { underRake, wheelRules } from "../missions/airship-wheel";
import type { Renderer } from "../rendering";
import { controlCar, undersideLevel } from "../zeppelin-underside";
import { meeting } from "./airship-jobs";
import type { RenderScene } from "./scene";

const { warn, lasts, every, burst } = wheelRules.rake;
export const rakeLook = {
  // Seconds between rounds, and how fast they cross, metres a second.
  gap: 0.11,
  speed: 260,
  // Where on the other airship they come from: her own control car.
  gun: { x: 52, y: undersideLevel + 1.2, z: 0 },
};
/** The rounds of the whole of it: when each comes in, seconds after the warning, and where. */
export const rakeRounds: (V3 & { t: number })[] = [];
for (let from = 0; from < lasts; from += every)
  for (let i = 0; i * rakeLook.gap < burst; i++) {
    const n = rakeRounds.length;
    // Walked along the car at the height of its windows, over a man who is down.
    rakeRounds.push({
      t: warn + from + i * rakeLook.gap,
      x: controlCar.x1 - 0.3 - ((i * rakeLook.gap) / burst) * (controlCar.x1 - controlCar.x0 - 0.8),
      y: undersideLevel + 1.35 + 0.35 * Math.sin(n * 2.4),
      z: n % 3 ? controlCar.z1 : controlCar.z0,
    });
  }

const at = new pc.Vec3();
const seen = new WeakMap<Renderer | BattleAudio, number>();
/** The rounds that came in since this was last asked, `t` seconds into it. */
function landed(who: Renderer | BattleAudio, t: number) {
  const from = seen.get(who) ?? t;
  seen.set(who, t);
  return t > from && t - from < 0.5 ? rakeRounds.filter((r) => r.t > from && r.t <= t) : [];
}

/** `ship` is the next airship as she stands this frame. */
export function drawRake(self: Renderer, g: RenderScene, tick: number, ship: pc.Entity | undefined) {
  const m = g.mission;
  if (!ship || !m || !underRake(m, tick)) return;
  const t = (tick - m.tally.rake) / 30,
    core = self.battle().core,
    { gun, speed } = rakeLook;
  ship.getWorldTransform().transformPoint(at.set(gun.x, gun.y, gun.z), at);
  for (const r of rakeRounds) {
    const far = Math.hypot(at.x - r.x, at.y - r.y, at.z - r.z),
      left = (r.t - t) * speed;
    if (left <= 0 || left > far) continue;
    const k = left / far,
      dx = (r.x - at.x) / far,
      dy = (r.y - at.y) / far,
      dz = (r.z - at.z) / far;
    core.streaks.push({
      x: r.x + (at.x - r.x) * k,
      y: r.y + (at.y - r.y) * k,
      z: r.z + (at.z - r.z) * k,
      dx,
      dy,
      dz,
      length: 14,
      kind: "tracer",
      width: 0.08,
    });
  }
  for (const r of landed(self, t)) self.weaponFx?.impact(r, "wood", { x: at.x - r.x, y: at.y - r.y, z: at.z - r.z }, Math.round(r.t * 100));
}

/** Her gun, late by the distance, and its rounds coming through the car. */
export function hearRake(audio: BattleAudio, g: RenderScene) {
  const m = g.mission;
  if (!m || !underRake(m, g.tick)) return;
  const { x, y, z } = meeting(m.tally.ram ?? 0),
    ear = g.localPlayer,
    range = (to: V3) => Math.hypot(to.x - ear.x, to.y - ear.y - 1.5, to.z - ear.z),
    // Nearer than she is, or she would not be heard over our own engines.
    gun = { x: ear.x + (x - ear.x) * 0.4, y: ear.y + (y - ear.y) * 0.4, z: ear.z + (z - ear.z) * 0.4 };
  for (const [i, r] of landed(audio, (g.tick - m.tally.rake) / 30).entries()) {
    const seed = Math.round(r.t * 100) + i;
    audio.play({ kind: "machineGun", at: gun, volume: 0.45, local: false, occluded: false, distance: range(gun), seed });
    audio.play({ kind: "impact", at: r, volume: 0.4, local: false, occluded: false, distance: range(r), seed, surface: "wood" });
  }
}
