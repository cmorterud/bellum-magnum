// Where a lone player's failed mission starts again: kept on the page only, for
// the next go on the same field at the same level.
import { resumeOf } from "../missions/flow";
import type { MissionResume } from "../missions/types";
import type { Difficulty } from "../sim-types";
import type { Game } from "../simulation";

let kept: { from: MissionResume; level: Difficulty } | undefined;

/** Once it is over: a failed go leaves its last big step, and a won one nothing. */
export function keepResume(g: Game) {
  const from = resumeOf(g.mission);
  kept = from && { from, level: g.botSettings.difficulty };
}
/** For the battle about to be built. */
export const resumeFor = (level: Difficulty): MissionResume | undefined => (kept?.level === level ? kept.from : undefined);
export const fromTheBeginning = () => (kept = undefined);
