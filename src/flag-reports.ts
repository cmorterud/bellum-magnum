// The map can be wrong (MapDefinition.reports, the St Eloi craters). Nobody is
// told who holds a flag there: a side knows what its own men last saw, and
// goes on believing it until one of them looks again. The bots plan on their
// side's reports, as the page draws the player's, so both are wrong together.
import type { Vec } from "./engine/vec";
import { eyeHeightOf } from "./crouch";
import { dist, groundHeight } from "./map";
import { lightAt } from "./night";
import type { Sector, Soldier, Team } from "./sim-types";
import type { Game } from "./simulation";
import { viewerOf } from "./team-colors";

/** Each side's own copy of the flags, in the order of Game.sectors, as it last saw them. */
export type FlagReports = Record<Team, Sector[]>;
export const reportRules = {
  // A man this near a crater sees who is in it, dark or not.
  near: 18,
  // Under a flare he sees it from here, if nothing stands between.
  lit: 65,
  light: 0.3,
  // How often the far look is taken.
  lookEvery: 15,
  // A report this old is drawn as an old one.
  old: 20 * 30,
};

export function createReports(g: Pick<Game, "map" | "scoring" | "sectors" | "tick">): FlagReports | undefined {
  if (!g.map.reports || g.scoring !== "domination") return undefined;
  const copy = () => g.sectors.map((s) => ({ ...s, seenAt: g.tick }));
  return { blue: copy(), red: copy() };
}

type Known = Pick<Game, "sectors" | "reports">;
/** The flags as a side believes them to stand: as they are, except where reports carry the news. */
export const knownFlags = (g: Known, team: Team): Sector[] => g.reports?.[team] ?? g.sectors;
/** The flags as the player's page shows them. Once the battle is over, everyone sees how it stood. */
export const shownFlags = (g: Known & Pick<Game, "localPlayer" | "phase">): Sector[] =>
  g.phase === "ended" ? g.sectors : knownFlags(g, viewerOf(g));

/** Seconds since a side last saw this flag, once that is long enough to matter. */
export function reportAge(g: Pick<Game, "tick" | "phase">, s: Pick<Sector, "seenAt">): number | undefined {
  if (s.seenAt === undefined || g.phase === "ended") return undefined;
  const age = g.tick - s.seenAt;
  return age < reportRules.old ? undefined : Math.floor(age / 30);
}
/** "2 min ago", as the map and the pause page say it. */
export const agoText = (seconds: number) =>
  seconds < 60 ? `${Math.floor(seconds / 10) * 10}s ago` : `${Math.floor(seconds / 60)} min ago`;
/** Whether a side has a man looking at this flag now, so that it hears of what happens there. */
export function witnessed(g: Pick<Game, "reports" | "tick">, team: Team, flag: string): boolean {
  const seen = g.reports?.[team].find((s) => s.id === flag)?.seenAt;
  return !g.reports || (seen !== undefined && g.tick - seen <= reportRules.lookEvery);
}

const looks = (p: Soldier) => p.hp > 0 && !p.downed;
function inView(g: Game, p: Soldier, s: Vec) {
  const to = { x: s.x, y: groundHeight(s.x, s.z, g.map) + 1.2, z: s.z };
  return g.collision.ray({ x: p.x, y: p.y + eyeHeightOf(p), z: p.z }, to) > 0.97;
}

/** Brings each side's reports up to date with what its men can see. */
export function advanceReports(g: Game) {
  const reports = g.reports;
  if (!reports) return;
  const look = g.tick % reportRules.lookEvery === 0;
  for (const [i, s] of g.sectors.entries()) {
    const lit = look && lightAt(g, s) >= reportRules.light;
    for (const team of ["blue", "red"] as const) {
      const seen = g.players.some(
        (p) => p.team === team && looks(p) && (dist(p, s) <= reportRules.near || (lit && dist(p, s) <= reportRules.lit && inView(g, p, s))),
      );
      if (!seen) continue;
      const known = reports[team][i],
        was = known.owner;
      Object.assign(known, {
        x: s.x,
        z: s.z,
        control: s.control,
        owner: s.owner,
        contested: s.contested,
        capturers: s.capturers,
        seenAt: g.tick,
      });
      if (was !== s.owner) g.emit({ type: "report", team, sector: s.id, owner: s.owner });
    }
  }
}
