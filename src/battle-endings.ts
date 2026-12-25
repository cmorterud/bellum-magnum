// How a historical battle ends (Mons proposal item 8, 2026-12-09): a short
// closing passage on the end screen, the bugle call that ends the day, and
// the battle honour written into the service record.
import { factionFor, type FactionId } from "./loadouts";
import type { Team } from "./sim-types";

export type BugleCall = "ceaseFire" | "retire" | "charge";
export interface BattleEnding {
  // The battle honour, as the service record names it.
  honour: string;
  title: string;
  text: string;
  // None aboard an airship.
  call?: BugleCall;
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
          text: "The bridges are lost and the bugles sound the Retire. The Royal Fusiliers fall back through the streets of Mons, carrying their wounded. By nightfall the BEF is giving up the canal: the retreat from Mons has begun.",
          call: "retire",
        },
  // 20 October 1917: L 49 came down almost whole in a field at Bourbonne-les-Bains.
  zeppelin: (taken) =>
    taken
      ? {
          title: "Down in a French field",
          text: "The French have the wheel. The airship sinks through the clouds and settles in a field, almost whole. Farmers with shotguns are first to reach it.",
        }
      : {
          title: "Home for Germany",
          text: "The last boarders are gone. The crew turn the wheel for home, and the airship slips away above the clouds.",
        },
};
const honours: Record<string, string> = { village: "Mons, 23 August 1914", zeppelin: "Airship L 49, October 1917" };

const sides: Record<string, { army: FactionId; draw: boolean }> = {
  village: { army: "british", draw: true },
  // Nobody took her from the crew.
  zeppelin: { army: "french", draw: false },
};

/** The battle's ending, or undefined on a battlefield without one. A draw counts for the side that only had to hold. */
export function battleEnding(map: { id: string }, winner: Winner): BattleEnding | undefined {
  const ending = endings[map.id],
    honour = honours[map.id];
  if (!ending || !honour) return undefined;
  // The army each ending is told for, and who has the day on a draw.
  const { army, draw } = sides[map.id];
  const held = winner === "draw" || winner == null ? draw : factionFor(map, winner) === army;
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
  // The cavalry's "Charge": three times up the chord, each quicker than the last.
  charge: [
    [2, 0, 0.13],
    [3, 0.15, 0.13],
    [4, 0.3, 0.32],
    [2, 0.68, 0.12],
    [3, 0.82, 0.12],
    [4, 0.96, 0.3],
    [3, 1.3, 0.11],
    [4, 1.43, 0.11],
    [5, 1.56, 1.1],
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
