// What a player is told, feels and hears of the mine (src/mine.ts): the
// warning and its count, the ground trembling before it, and its roar.
import { mineLethal, mineRules } from "./mine";
import { dist } from "./map";
import type { Game } from "./simulation";
import type { V3, Vec } from "./engine/vec";

type MineScene = Pick<Game, "mine" | "tick" | "map" | "localPlayer" | "phase">;

/** The line on the screen now, if any: the news of it, then its last ten seconds, then the crater. */
export function mineLine(g: MineScene): string | undefined {
  const m = g.mine,
    p = g.localPlayer;
  if (!m || !p || p.hp <= 0 || g.phase !== "playing") return;
  const left = m.at - g.tick,
    seconds = Math.ceil(left / 30),
    near = dist(p, m) < mineLethal(g.map) + mineRules.clearance,
    words = g.map.moment?.words;
  // The store that players blow up on a raid (src/missions/raid-store.ts).
  if (g.map.mission)
    return left <= 0 || left > mineRules.warning ? undefined : near ? `GET CLEAR · ${seconds}` : `BOTH FUSES BURN · ${seconds}`;
  if (left <= 0) return left > -45 || left < -150 ? undefined : `${words?.done ?? "THE MINE IS UP"} · TAKE THE CRATER`;
  if (left > mineRules.warning) return;
  if (near) return `YOU ARE ${words?.under ?? "ON THE MINE"} · GET CLEAR · ${seconds}`;
  if (left > mineRules.warning - 150) return `${words?.name ?? "MINE UNDER NO MAN'S LAND"} · ${seconds} SECONDS`;
  return left <= 300 ? `${words?.name ?? "MINE"} · ${seconds}` : undefined;
}

/** How hard the ground trembles before it goes up, 0 to 1. */
export function mineTremble(g: Pick<Game, "mine" | "tick" | "phase">): number {
  const left = g.mine && g.phase === "playing" ? g.mine.at - g.tick : 0;
  return left > 0 && left <= mineRules.tremble ? (1 - left / mineRules.tremble) ** 1.5 * 0.9 + 0.1 : 0;
}

/** Seconds its sound takes to reach an ear, and how loud it is there. */
export function mineHeard(at: V3, ear: Vec) {
  const d = dist(at, ear);
  return { delay: d / 340, level: 1 / (1 + (d / 110) ** 1.4) };
}

/** Whether its ground should show on the maps: from the warning until it goes up. */
export const mineMarked = (g: Pick<Game, "mine" | "tick" | "phase">) =>
  !!g.mine && g.phase === "playing" && g.tick >= g.mine.at - mineRules.warning && g.tick < g.mine.at;
