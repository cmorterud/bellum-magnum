// What may happen behind the first trench in one ride and not in the next: the
// enemy's reserve, his field guns, and a troop of ours that gets down to help
// (src/missions/pacing.ts picks when). Where each comes from is drawn afresh.
import type { ChargeSetting } from "../cavalry/setting";
import { groundHeight } from "../map";
import type { Soldier } from "../sim-types";
import type { Game } from "../simulation";
import { bringOn, forParty, isPlayer, placeAt, players, standing } from "./crew";
import { pick } from "./variety";
import type { MissionBeats, MissionState, Post } from "./types";

export const chargeBeatRules = {
  // Men who come out of the town together, for one player.
  reserve: { recruit: 4, regular: 6, veteran: 7 },
  // The field guns: a burst every so many ticks, for so long, this wide of a player.
  battery: { every: 26, seconds: 13, wide: 30 },
  troop: { recruit: 6, regular: 5, veteran: 4 },
};
const R = chargeBeatRules;

/** Out of the middle of the town, or from behind the houses at its north or south end. */
export const waysIn = (s: ChargeSetting) => [
  { x: s.town.x + 2, z: s.town.z },
  { x: s.town.x + 2, z: s.town.z - s.half * 0.88 },
  { x: s.town.x + 2, z: s.town.z + s.half * 0.88 },
];
export const row = (g: Pick<Game, "map">, from: { x: number; z: number }, k: number, yaw: number): Post => {
  const x = from.x - (k % 2) * 1.8,
    z = from.z + (k - 2) * 1.9;
  return { x, z, y: groundHeight(x, z, g.map), yaw };
};
/** Men of ours who are neither players nor already on the field. */
const spare = (g: Game, m: MissionState): Soldier | undefined =>
  g.players.find((p) => p.team === g.map.mission!.team && p.hp <= 0 && !isPlayer(g, p) && !m.roles[p.id]);

/** `burst` lets the enemy's shrapnel go over a place, as on the ride. */
export function chargeBeats(s: ChargeSetting, burst: (g: Game, m: MissionState, at: { x: number; z: number }) => void): MissionBeats {
  return {
    first: 0,
    apart: [16, 30],
    most: 3,
    list: [
      {
        id: "reserve",
        during: ["wells"],
        seconds: 14,
        says: { text: "THEY ARE COMING OUT OF THE TOWN", good: false },
        begin(g, m) {
          const from = pick(m, "reserve", waysIn(s));
          for (let k = 0; k < forParty(g, R.reserve); k++) bringOn(g, m, row(g, from, k, Math.PI / 2), { kind: "hunt" });
        },
      },
      {
        id: "battery",
        during: ["split", "wells"],
        chance: 0.75,
        seconds: R.battery.seconds,
        says: { text: "THEIR GUNS HAVE FOUND US · KEEP MOVING", good: false },
        can: (g) => players(g).some((p) => standing(p) && p.horse),
        begin() {},
        tick(g, m) {
          if (g.tick % R.battery.every) return;
          const riders = players(g).filter(standing),
            at = riders[Math.floor(g.random() * riders.length)];
          if (at) burst(g, m, { x: at.x + (g.random() - 0.5) * R.battery.wide, z: at.z + (g.random() - 0.5) * R.battery.wide });
        },
      },
      {
        id: "troop",
        during: ["split", "wells"],
        chance: 0.6,
        seconds: 8,
        says: { text: "A TROOP OF OURS IS COMING UP ON FOOT", good: true },
        can: (g, m) => !!spare(g, m),
        begin(g, m) {
          const lead = players(g).find(standing),
            z = Math.max(-s.half * 0.6, Math.min(s.half * 0.6, lead?.z ?? 0)),
            from = { x: Math.min(...s.trenches[1].pieces.map((p) => p.x)) - 5, z };
          for (let k = 0; k < forParty(g, R.troop, -0.15); k++) {
            const man = spare(g, m);
            if (!man) return;
            const at = row(g, from, k, -Math.PI / 2);
            placeAt(g, man, at);
            m.roles[man.id] = { kind: "storm", goal: { x: at.x - 6, y: at.y, z: at.z } };
          }
        },
      },
    ],
  };
}
