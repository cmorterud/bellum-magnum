import { laneOpen } from "./offensive-lanes";
import type { OrdersState } from "./orders";
import type { Sector } from "./sim-types";
import type { Game } from "./simulation";

export const sectorIndex = (g: Pick<Game, "sectors">, s: Sector | number) => (typeof s === "number" ? s : g.sectors.indexOf(s));

// Whether a flag can change hands now: always, outside this mode.
export type Fought = Pick<Game, "offensive" | "sectors"> & { orders?: OrdersState };
export function objectiveOpen(g: Fought, s: Sector | number): boolean {
  // Changing Orders is fought at one flag at a time (src/orders.ts).
  if (g.orders) return g.orders.flag === sectorIndex(g, s);
  const o = g.offensive;
  if (!o) return true;
  const i = sectorIndex(g, s);
  return o.lanes ? laneOpen(o.lanes, i) : !!o.phases[o.phase]?.includes(i);
}
