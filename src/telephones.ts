// The telephone each side calls its artillery by: a set on a pole a short way
// behind its flag. An enemy spy can cut its line (src/spy.ts), and then that
// side's next strike comes late.
//
// Like the aid posts, they are placed once from the map as it was drawn, so
// the room and every client agree without a word sent, and they are scenery.
import { settle } from "./aid-posts";
import type { Vec } from "./engine/vec";
import { dist, type MapDefinition } from "./map";
import { mapTraits } from "./map-traits";
import { flagPhase, objectiveOpen, phaseSpawn } from "./offensive";
import type { Team } from "./sim-types";
import type { Game } from "./simulation";

export const telephoneRules = {
  /** How far behind its flag it stands (metres), and never more than this share of the way back. */
  behind: 20,
  share: 0.55,
  /** To one side of the straight way back, clear of the aid post. */
  aside: 11,
  /** Clear of an aid post or another set by this much. */
  apart: 4,
  /** A cut line holds up the next strike this long. */
  late: 30 * 30,
  /** And is mended after this. */
  mended: 90 * 30,
};

export interface Telephone extends Vec {
  team: Team;
  /** The flag it stands behind, by index; -1 where there are none. */
  flag: number;
}

function place(map: MapDefinition, from: Vec, home: Vec, taken: readonly Vec[]): Vec | undefined {
  const { behind, share, aside } = telephoneRules,
    gap = dist(from, home) || 1,
    [x, z] = [(home.x - from.x) / gap, (home.z - from.z) / gap],
    back = Math.min(behind, gap * share);
  for (const side of [aside, -aside, 0, 2 * aside, -2 * aside]) {
    const at = settle(map, { x: from.x + x * back - z * side, z: from.z + z * back + x * side });
    if (at && taken.every((t) => dist(t, at) > telephoneRules.apart)) return at;
  }
}

/** Every telephone of a battle, for all its phases. Empty where nobody calls artillery. */
export function layTelephones(g: Pick<Game, "map" | "sectors" | "offensive" | "aidPosts">): Telephone[] {
  const { map, offensive, sectors } = g,
    traits = mapTraits(map),
    set: Telephone[] = [];
  if (map.artillery === false || map.sky || map.fort || map.hold || map.mission || traits.practice || traits.testRange) return set;
  for (const team of ["blue", "red"] as const) {
    const { spawn } = map,
      middle = { x: (spawn.blue.x + spawn.red.x) / 2, z: (spawn.blue.z + spawn.red.z) / 2 };
    const flags = offensive
      ? sectors.map((_, i) => i)
      : [sectors.length ? sectors.reduce((a, s, i) => (dist(s, spawn[team]) < dist(sectors[a], spawn[team]) ? i : a), 0) : -1];
    for (const flag of flags) {
      const phase = offensive ? flagPhase(offensive, flag) : 0;
      if (phase < 0) continue;
      const at = place(map, sectors[flag] ?? middle, offensive ? phaseSpawn(map, phase, team) : spawn[team], [...g.aidPosts, ...set]);
      if (at) set.push({ ...at, team, flag });
    }
  }
  return set;
}

/** The one a side talks on now: behind a flag that can change hands. */
export const telephoneOf = (g: Pick<Game, "telephones" | "offensive" | "sectors">, team: Team) =>
  g.telephones.find((t) => t.team === team && (!g.offensive || t.flag < 0 || objectiveOpen(g, t.flag)));

export const lineCut = (g: Pick<Game, "linesCut" | "tick">, team: Team) => g.tick < (g.linesCut[team] ?? 0);

export function cutLine(g: Game, team: Team) {
  g.linesCut = { ...g.linesCut, [team]: g.tick + telephoneRules.mended };
  g.artillery.readyAt[team] = Math.max(g.tick, g.artillery.readyAt[team]) + telephoneRules.late;
}
