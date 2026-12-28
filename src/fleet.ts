import { coastalRules } from "./coastal-scenery";

// The ships lying off Anzac in August 1915: where they are, how big, and
// where their guns stand. The simulation reads the guns
// (MapDefinition.navalGunfire), so moving one is a rules change; how the ships
// look is src/fleet-mesh.ts and touches nothing.

export type ShipKind = "battleship" | "cruiser" | "transport";
export interface Ship {
  kind: ShipKind;
  x: number;
  z: number;
  /** Stem to stern and side to side at the deck, in metres. All lie bows to the north (-z). */
  length: number;
  beam: number;
  /** The main deck over the water. */
  deck: number;
  /** Where each turret stands along her, from amidships. */
  turrets: readonly number[];
  /** The top of her forward funnel, which smokes: along her, and over the water. */
  funnel: { z: number; top: number };
}
// The height of a turret's deck is set by its guns: they fire from 5.55 m over the sea.
export const gallipoliShips: readonly Ship[] = [
  { kind: "cruiser", x: -250, z: -110, length: 98, beam: 14, deck: 3.7, turrets: [-25.92, 24.48], funnel: { z: -8, top: 16.2 } },
  { kind: "battleship", x: -300, z: 30, length: 94, beam: 16, deck: 3.7, turrets: [-23.04, 21.76], funnel: { z: -5.4, top: 15.8 } },
  { kind: "transport", x: -225, z: 135, length: 78, beam: 10.5, deck: 4.4, turrets: [], funnel: { z: -1, top: 17.4 } },
];
/** How far toward the shore of a turret's own centre its guns are reckoned to stand. */
export const turretReach = 2.4;
/** The warships' turret guns, laid toward the shore: ANZAC's artillery fires from these points. */
export const gallipoliTurrets = () =>
  gallipoliShips.flatMap((s) => s.turrets.map((t) => ({ x: s.x + turretReach, y: coastalRules.seaLevel + 4.4, z: s.z + t })));

/** Coal smoke from the forward funnel of each ship, with steam kept up. */
export const fleetSmoke = () =>
  gallipoliShips.map(({ x, z, funnel }) => ({ x, z: z + funnel.z, y: coastalRules.seaLevel + funnel.top, scale: 0.55 }));
