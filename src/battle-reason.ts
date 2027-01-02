// Why a battle was won or lost: one short line from the player's side of it,
// the same on the field as the battle ends (src/app/battle-close.ts) and over
// the results (src/app/results.ts).
import { heldFor } from "./horde/plan";
import type { Game } from "./simulation";

export const resultWord = (g: Pick<Game, "winner" | "localPlayer">) =>
  g.winner === "draw" ? "Draw" : g.winner === g.localPlayer.team ? "Victory" : "Defeat";

export function battleReason(g: Game): string {
  const own = g.localPlayer.team,
    won = g.winner === own,
    who = won ? "Your side" : "The enemy",
    level = g.winner === "draw";
  if (g.mission) return g.mission.reason ?? "";
  if (g.horde) return `You held out for ${heldFor(g.horde, g.tick)}`;
  if (g.hold) return won === (own === g.offensive?.defender) ? "Every wave was beaten" : "The last flag fell";
  const out = g.reinforcements.eliminated;
  if (out.length === 2) return "Both sides ran out of men";
  if (out.length) return out[0] === own ? "Your side ran out of men" : "The enemy ran out of men";
  if (g.orders) return level ? "Both sides won as many orders" : `${who} won more orders`;
  const o = g.offensive;
  if (o?.result === "taken") return `${o.attacker === own ? "Your side" : "The enemy"} took every flag`;
  if (o) return o.attacker === own ? "Time ran out before the last flag" : "You held out until time ran out";
  if (level) return "The scores were level at the end";
  const reached = g.scoreLimit !== null && Math.max(g.scores.blue, g.scores.red) >= g.scoreLimit;
  if (g.scoring === "ctf") return reached ? `${who} captured ${g.scoreLimit} flags` : `${who} captured more flags`;
  return reached ? `${who} reached ${g.scoreLimit} points first` : `${who} had more points at the end`;
}
