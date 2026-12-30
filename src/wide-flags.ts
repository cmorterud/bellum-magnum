// Spring Offensive with its flags farther apart, on a longer field: 352 m from
// end to end instead of 288, and over 60 m between neighbouring flags instead of
// 40 to 55 (src/maps/spring-offensive/layout.ts). The attack also starts at the
// back of its own first line and goes up through the trenches.
//
// And Ypres with 40 m more behind each side's lines, 336 m from end to end instead
// of 256 (src/ypres-map.ts longYpresMap).
//
// On trial, and off for players until Cody has walked round them (2026-12-30). A
// solo page with ?wideflags=1 plays it, in any mode; nothing in the game links
// there. No online room has it. To give it to everybody: build
// `springOffensiveMap` from the `wide` layout, drop the other one with this
// file, and raise coopProtocol.
import type { MapDefinition } from "./map";
import { longYpresMap, ypresMap } from "./ypres-map";
import { springOffensiveMap, wideSpringOffensiveMap } from "./spring-offensive-map";

export const wideFlagsOffered: boolean = false;

/** This battlefield with its flags farther apart, or undefined where there is no such thing to try. */
export const wideFlagsOf = (map: MapDefinition) =>
  map === springOffensiveMap ? wideSpringOffensiveMap : map === ypresMap ? longYpresMap : undefined;
