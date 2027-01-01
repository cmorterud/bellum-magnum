// One line on the death card with what he comes back for, as it stood when he
// fell. A third of the players who left in mid-battle did so within ten seconds
// of a death, three times what chance would give (2027-01-01), and the card
// only looked back. It says nothing that the page doesn't show him already, and
// nothing at all where there is nothing near.
import { shownFlags } from "./flag-reports";
import { gunnerOffered } from "./gunner-turn";
import { objectiveOpen } from "./objective-open";
import type { Game } from "./simulation";
import { enemyAhead } from "./team-colors";
import { valourOf, valourReady, valourRules } from "./valour";

export const deathNextRules = {
  /** A flag this far on is nearly won (share of the way). */
  nearly: 0.35,
  /** One of ours is going once this much of it is gone. */
  going: 0.15,
  /** The turn at the plane's gun is in sight from this share of its price. */
  reward: 0.5,
};

/** `reward`: he sees the meter, which somebody in his first minutes does not. */
export function deathNext(g: Game, reward: boolean): string {
  const p = g.localPlayer;
  if (g.phase !== "playing" || g.mission) return "";
  const offered = reward && gunnerOffered(g.map);
  if (offered && valourReady(p)) return "Your turn at the plane's gun is ready. Use it when you are back.";
  if (g.ctf) {
    const carried = g.ctf.flags.filter((f) => f.state === "carried");
    if (carried.some((f) => f.team !== p.team && f.carrier !== p.id)) return "Your side is carrying their flag home. Come back and help.";
    if (carried.some((f) => f.team === p.team)) return "They have your flag. Come back and stop whoever carries it.";
  } else {
    const open = shownFlags(g)
      .map((s) => ({ s, ours: enemyAhead(s.control, p.team) ? 0 : Math.abs(s.control) }))
      .filter((_, i) => objectiveOpen(g, i));
    // The flag nearest to falling first: a man more or less decides it.
    const winning = open
      .filter(({ s, ours }) => s.owner !== p.team && ours >= deathNextRules.nearly && ours < 1)
      .sort((a, b) => b.ours - a.ours)[0];
    if (winning) return `Flag ${winning.s.id} is ${Math.floor(winning.ours * 100)}% yours. Come back and finish it.`;
    const losing = open.filter(({ s, ours }) => s.owner === p.team && ours <= 1 - deathNextRules.going).sort((a, b) => a.ours - b.ours)[0];
    if (losing) return `They are taking flag ${losing.s.id} from you. Come back and hold it.`;
  }
  const short = valourRules.cost - valourOf(p);
  if (!offered || valourOf(p) < valourRules.cost * deathNextRules.reward) return "";
  const kills = Math.ceil(short / valourRules.kill);
  return `${kills === 1 ? "One more kill" : `${kills} more kills`}, or ${short <= valourRules.capture ? "a flag" : "flags"}, and you get the gun of a plane.`;
}

/** The same line for as long as he is down: the card is read out again each time it changes. */
export class DeathNext {
  private death = "";
  private line = "";
  of(g: Game, reward: boolean) {
    const p = g.localPlayer,
      death = `${p.deaths}:${p.lastDeath?.tick}`;
    if (this.death !== death) {
      this.death = death;
      this.line = deathNext(g, reward);
    }
    return this.line;
  }
}
