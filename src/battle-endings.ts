// How a historical battle ends (Mons proposal item 8, 2026-12-09): a short
// closing passage on the end screen, the bugle call that ends the day, and
// the battle honour written into the service record. Nimy only so far.
import { factionFor, type FactionId } from "./loadouts";
import type { Team } from "./sim-types";

export type BugleCall = "ceaseFire" | "retire";
export interface BattleEnding {
  // The battle honour, as the service record names it.
  honour: string;
  title: string;
  text: string;
  call: BugleCall;
}

type Winner = Team | "draw" | null | undefined;

const endings: Record<string, (held: boolean) => Omit<BattleEnding, "honour">> = {
  // 23 August 1914: the Germans took the Nimy crossings in the afternoon; at
  // dusk the firing died away and in the night the BEF began the retreat.
  village: (held) =>
    held
      ? {
          title: "Cease fire at dusk",
          text: "The Germans have not crossed. As the light goes the firing dies away along the canal and the bugles sound Cease Fire. In the night the order comes to fall back with the rest of the BEF: the retreat from Mons has begun.",
          call: "ceaseFire",
        }
      : {
          title: "Withdrawal from the salient",
          text: "The bridges are lost and the bugles sound the Retire. The Royal Fusiliers fall back through Nimy and the Mons streets, carrying their wounded. By nightfall the BEF is giving up the canal: the retreat from Mons has begun.",
          call: "retire",
        },
};
const honours: Record<string, string> = { village: "Mons, 23 August 1914" };

/** The battle's ending, or undefined on a battlefield without one. A draw counts as the line held. */
export function battleEnding(map: { id: string }, winner: Winner): BattleEnding | undefined {
  const ending = endings[map.id],
    honour = honours[map.id];
  if (!ending || !honour) return undefined;
  const british: FactionId = "british";
  const held = winner === "draw" || winner == null || factionFor(map, winner) === british;
  return { honour, ...ending(held) };
}

// The calls as bugle notes on the harmonic series of a bugle in B flat
// (written C, G, C, E, G: the only notes it has), in seconds: [harmonic, start, length].
// Simplified renderings, not transcriptions of the drill-book calls.
export const bugleNotes: Record<BugleCall, [number, number, number][]> = {
  ceaseFire: [
    [4, 0, 0.9],
    [3, 1.0, 0.25],
    [4, 1.3, 0.25],
    [5, 1.6, 1.4],
    [4, 3.2, 0.25],
    [3, 3.5, 1.6],
  ],
  retire: [
    [3, 0, 0.3],
    [4, 0.35, 0.3],
    [5, 0.7, 0.3],
    [6, 1.05, 0.9],
    [5, 2.05, 0.3],
    [4, 2.4, 0.3],
    [3, 2.75, 1.4],
  ],
};
// B flat bugle: harmonic 2 sounds B flat 3.
export const bugleFundamental = 116.54;
