// Where a bot commander takes his tank (src/tanks.ts drives it there).
import type { Vec } from "./engine/vec";
import { tankJobGoal } from "./flag-job-state";
import { dist } from "./map";
import { objectiveOpen } from "./objective-open";
import type { Team } from "./sim-types";
import type { Game } from "./simulation";

// A bot commander: make for the nearest flag not yet held, stop short of it,
// and shoot whatever enemy it can see.
export function tankObjective(g: Game, team: Team, from: Vec): Vec | undefined {
  // A flag that waits for the tank itself comes first (src/flag-jobs.ts).
  const wanted = tankJobGoal(g, team);
  if (wanted) return wanted;
  const ctf = g.scoring === "ctf";
  const sectors = g.sectors.filter((s) => (ctf ? s.home !== team : (s.owner !== team || s.contested) && objectiveOpen(g, s)));
  // A tank can't take a flag itself, so it goes where the fight is: an
  // enemy-held or contested flag before a quiet neutral one its infantry
  // may never come to (the Spring Offensive's rear flags behind the spawn).
  const fought = ctf ? sectors : sectors.filter((s) => (s.owner && s.owner !== team) || s.contested);
  const pick =
    (fought.length ? fought : sectors.length ? sectors : g.sectors.filter((s) => s.home !== team)).sort(
      (a, b) => dist(a, from) - dist(b, from),
    )[0] ?? g.sectors[0];
  return pick ? { x: pick.x, z: pick.z } : undefined;
}
