import { cutOut } from "./map-cut";
import { lazyMap, mapWork } from "./lazy-map";
import type { MapDefinition } from "./map";
import { gateGround } from "./maps/verdun/gate";
import { souvilleCut } from "./souville-cut";
import { verdunMap, verdunSites } from "./verdun-map";

// Verdun for phones (Cody, 2026-12-31): the western half of the big field and
// nothing else, since the whole of it takes more memory than a phone has. It is
// the end of Verdun's attack. Germany has Thiaumont already and goes on through
// Fleury and the living wood to the gate of Fort Souville, the last fort
// before the town. Same ground and same places as there (src/map-cut.ts), so a
// change to Verdun's west changes this too; src/souville-map.test.ts says what must hold.

const at = (x: number, z: number) => ({ x: x - souvilleCut.x, z });
const flag = (site: keyof typeof verdunSites, id: string, home?: "blue" | "red") => {
  const { name, x, z } = verdunSites[site];
  return { id, name, ...at(x, z), ...(home ? { home } : {}) };
};
const name = "Verdun: the last fort";

/** Domination and capture the flag, over the whole of it. */
export const souvilleMap: MapDefinition = lazyMap({ id: "souville", name }, function* () {
  yield* mapWork(verdunMap);
  yield "map";
  const map: MapDefinition = {
    id: "souville",
    name,
    navSpacing: verdunMap.navSpacing,
    scoring: "domination",
    defaultTeamSize: 8,
    ...cutOut(verdunMap, souvilleCut),
    boundary: { ...verdunMap.boundary!, gaps: [{ ...gateGround, ...at(gateGround.x - 7, gateGround.z) }] },
    backdrop: true,
    // No man's land runs from the French posts eastward.
    noMansLand: { width: 80, x: 48, scarPonds: true },
    spawn: { blue: at(-141, 0), red: at(14, 0) },
    sectors: [
      flag("souville", "A", "blue"),
      flag("steFine", "B", "blue"),
      // An odd one in the middle: with three flags a side each side took its own and stood there.
      { id: "C", name: "Ravin des Vignes", ...at(-68, -12) },
      flag("fleury", "D", "red"),
      flag("cheminees", "E", "red"),
    ],
    landmarks: Object.values(verdunSites)
      .map((site) => ({ ...site, ...at(site.x, site.z) }))
      .filter((site) => Math.abs(site.x) < souvilleCut.play.width / 2),
    ctfLayout: {
      pickups: [
        { id: "A", team: "blue", name: "Souville glacis", ...at(-130, -26) },
        { id: "B", team: "blue", name: "Chapitre Wood", ...at(-95, -38) },
        { id: "C", team: "blue", name: "Chapelle Sainte-Fine", ...at(-114, 18) },
        { id: "D", team: "red", name: "Quatre Cheminées", ...at(-14, -40) },
        { id: "E", team: "red", name: "Thiaumont", ...at(0, 3) },
        { id: "F", team: "red", name: "Fleury", ...at(-36, 25) },
      ],
      drops: {
        blue: { name: "Support post", ...at(-100, 0) },
        red: { name: "Forward post", ...at(-28, 0) },
      },
    },
  };
  return map;
});

/**
 * As it opens: attack and defend, the end of Verdun's own. The wood and the chapel, 59 m apart, fall
 * one after the other here: a side of 8 could not hold the one while it took the other.
 */
export const souvilleOffensiveMap: MapDefinition = lazyMap({ id: "souville", name }, function* () {
  yield* mapWork(souvilleMap);
  return {
    ...souvilleMap,
    sectors: [
      flag("fleury", "A", "blue"),
      flag("poudriere", "B", "blue"),
      flag("chapitreRear", "C", "blue"),
      flag("steFine", "D", "blue"),
      flag("souville", "E", "blue"),
    ],
    offensive: {
      attacker: "red",
      lull: true,
      phases: [
        { flags: ["A", "B"], spawn: { red: at(14, 0), blue: at(-138, 0) } },
        { flags: ["C"], spawn: { red: at(-54, 0), blue: at(-145, 0) } },
        { flags: ["D"], spawn: { red: at(-80, 0), blue: at(-145, 0) } },
        { flags: ["E"], spawn: { red: at(-104, 0), blue: at(-145, 0) } },
      ],
      pool: { perSoldier: 6, perPhase: 2.5 },
      clock: { start: 450, perPhase: 15 },
      captureTicks: 10 * 30,
      waves: true,
      stand: 4,
      straightBack: true,
      zeroHour: { bombardSeconds: 15, creep: { liftMetres: 8, liftSeconds: 3 } },
      even: () => souvilleMap,
    },
  };
});
