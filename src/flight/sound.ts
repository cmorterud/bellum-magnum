// What the crew of an aeroplane hears: her engine working harder as the
// throttle opens and she gathers way, the pilot's gun, the guns that shoot at
// them, and everything that bursts. Cues for the battle's sound (src/battle-audio.ts).
import type { SoundCue } from "../battlefield";
import type { V3 } from "../engine/vec";
import type { MissionState } from "../missions/types";
import type { Event, Soldier } from "../sim-types";
import type { Game } from "../simulation";

const apart = (a: V3, b: V3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

export function engineNote(m: MissionState) {
  const a = m.air!,
    dead = a.hp <= 0;
  if (m.tally.wreck) return { level: 0, pitch: 0.6 };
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
  if (a.firedAt > from)
    cues.push({ kind: "machineGun", weaponId: "Vickers", at: ear, volume: 0.5, local: true, distance: 1, seed: a.firedAt, arrived: true });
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
export function burstSounds(e: Extract<Event, { type: "mission" }>, p: V3): SoundCue[] {
  if (e.phase !== "burst") return [];
  const d = apart(e.at, p),
    seed = Math.round(e.at.x * 7 + e.at.z * 13),
    cue = (kind: SoundCue["kind"], reach: number, volume: number, more: Partial<SoundCue> = {}): SoundCue[] =>
      d < reach ? [{ kind, at: e.at, volume: volume * (1 - (d / reach) * 0.8), distance: d, seed, ...more }] : [];
  switch (e.kind) {
    case "archie":
      return cue("grenade", 260, 0.6);
    case "hit":
      return cue("impact", 60, 0.5, { surface: d < 8 ? "wood" : "metal", arrived: true });
    case "bomb":
      return cue("artillery", 900, 0.75);
    case "wagon":
      return cue("artillery", 1400, 1);
    case "crash":
      return cue("artillery", 900, d < 12 ? 1 : 0.6);
    case "shell":
      return cue("artillery", 1100, 0.7, { blast: "field" });
    case "well":
      return cue("artillery", 1400, 1, { blast: "heavy" });
    case "shrapnel":
      return cue("grenade", 420, 0.55);
    case "balloon":
      return cue("artillery", 900, 0.6);
    default:
      return cue("grenade", 500, 0.8);
  }
}
