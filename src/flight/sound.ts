// What the crew of an aeroplane hears: her engine working harder as the
// throttle opens and she gathers way, the pilot's gun, the guns that shoot at
// them. Cues for the battle's sound (src/battle-audio.ts).
import type { SoundCue } from "../battlefield";
import type { V3 } from "../engine/vec";
import { rails } from "../missions/dawn/rules";
import { patrolSeconds } from "../missions/dawn/squadron";
import { crewOf, seenFrom } from "../missions/dawn/state";
import type { MissionState } from "../missions/types";
import type { Soldier } from "../sim-types";
import type { Game } from "../simulation";

const apart = (a: V3, b: V3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** The engine a man hears: his own, or the other crew's while he has none. */
export function engineNote(m: MissionState, tick: number, soldier: number) {
  const a = seenFrom(m, soldier)?.c;
  if (!a) return { level: 0, pitch: 0.6 };
  const dead = a.hp <= 0;
  if (a.wreck) return { level: 0, pitch: 0.6 };
  // Till the propeller is swung there is only the rest of the squadron, warming up on either side.
  if (m.stage === "takeoff" && patrolSeconds(m, tick) < rails.swing) return { level: 0.35, pitch: 0.7 };
  // Nothing but the wind in the wires; or coughing.
  if (a.engine === "dead") return { level: 0.12, pitch: 0.4 };
  if (a.engine === "failing" && (tick * 7) % 31 < 9) return { level: 0.3, pitch: 0.55 };
  // Ticking over she grumbles; flat out in a dive she howls.
  return {
    level: dead ? 0.35 : 0.75 + a.throttle * 0.9 + Math.max(0, a.speed / 54 - 0.6) * 0.6,
    pitch: (dead ? 0.5 : 0.62 + a.throttle * 0.5) + (a.speed / 54) * 0.28,
  };
}
/** The Vickers through the propeller, and machine guns on the ground and in the scouts, for the ticks since `from`. */
export function flightSounds(g: Game, from: number, p: Soldier): SoundCue[] {
  const a = g.mission?.air,
    cues: SoundCue[] = [];
  if (!a) return cues;
  const ear = { x: p.x, y: p.y + 1.6, z: p.z };
  const crew = crewOf(g.mission, p.id);
  for (const c of a.crews) {
    if (c.firedAt <= from) continue;
    const own = c === crew,
      at = g.players[c.pilot] ?? p,
      d = own ? 1 : apart(at, ear);
    if (d > 400) continue;
    cues.push({
      kind: "machineGun",
      weaponId: "Vickers",
      at: own ? ear : { x: at.x, y: at.y, z: at.z },
      volume: own ? 0.5 : 0.4 * (1 - d / 500),
      local: own,
      distance: d,
      seed: c.firedAt + c.id,
      arrived: true,
    });
  }
  let near: { d: number; at: V3; id: number } | undefined;
  for (const b of g.projectiles) {
    if (b.actor >= 0 || b.bornAt <= from) continue;
    const at = b.origin ?? b,
      d = apart(at, ear);
    if (!near || d < near.d) near = { d, at, id: b.id };
  }
  if (near && near.d < 400)
    cues.push({
      kind: "machineGun",
      weaponId: "MG 08/15",
      at: near.at,
      volume: 0.42 * (1 - near.d / 500),
      distance: near.d,
      seed: near.id,
      arrived: true,
    });
  return cues;
}
