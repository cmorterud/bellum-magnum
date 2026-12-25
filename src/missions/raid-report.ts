// The raid report on the page at the end: what the party did, in numbers.
import type { Game } from "../simulation";
import { players } from "./crew";

export function raidReport(g: Pick<Game, "mission" | "players" | "humanPlayerIds">): [name: string, value: string][] {
  const m = g.mission!,
    t = m.tally,
    party = players(g),
    home = party.filter((p) => m.out[p.id] !== undefined && p.hp > 0).length;
  const seen = t.seen ?? 0;
  return [
    ["Guards who saw you", seen ? String(seen) : "None"],
    ["Dugout", t.unseen === 1 ? "In and out unseen" : t.unseen === 0 ? "They saw you" : "You didn't get there"],
    ["Germans killed", String(t.kills ?? 0)],
    ["Shots fired", String(t.shots ?? 0)],
    ["Home", party.length > 1 ? `${home} of ${party.length}` : home ? "Yes" : "No"],
  ];
}
