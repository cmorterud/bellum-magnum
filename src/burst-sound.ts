// Shells, bombs and hits of a mission as they are heard (src/missions/types.ts,
// the event "burst"). Cues for the battle's sound (src/battle-audio.ts).
import type { SoundCue } from "./battlefield";
import type { V3 } from "./engine/vec";
import type { Event } from "./sim-types";

const apart = (a: V3, b: V3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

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
    case "petrol":
      return cue("artillery", 1400, 1);
    case "crash":
      return cue("artillery", 900, d < 12 ? 1 : 0.6);
    case "shell":
      return cue("artillery", 1100, 0.7, { blast: "field" });
    case "well":
      return cue("artillery", 1400, 1, { blast: "heavy" });
    case "shrapnel":
      return cue("grenade", 420, 0.55);
    case "green":
    case "red":
      return cue("grenade", 200, 0.18);
    case "balloon":
      return cue("artillery", 900, 0.6);
    default:
      return cue("grenade", 500, 0.8);
  }
}
