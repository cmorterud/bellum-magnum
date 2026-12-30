// Ypres with 40 m more behind each side's lines, 336 m from end to end instead
// of 256 (src/ypres-map.ts longYpresMap).
//
// On trial, and off for players until Cody has walked round it (2026-12-30). A
// solo page with ?wideflags=1 plays it, in any mode; nothing in the game links
// there. No online room has it. To give it to everybody: put it in the place of
// `ypresMap`, drop the other one with this file, and raise coopProtocol.
import type { MapDefinition } from "./map";
import { longYpresMap, ypresMap } from "./ypres-map";

export const wideFlagsOffered: boolean = false;

/** The longer layout of this battlefield, or undefined where there is no such thing to try. */
export const wideFlagsOf = (map: MapDefinition) => (map === ypresMap ? longYpresMap : undefined);
