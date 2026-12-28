// What the background workers are told of a battlefield's ground (src/surface-bake.ts), and the
// jobs its shaping is cut into. The page asks for them as it builds a battle; the website asks
// for the same ones while a visitor reads, so that the battle finds them made (src/site/draw-ahead.ts).
import { craterSoil } from "./crater-marks";
import type { Crater } from "./destruction";
import { groundCuts, groundMap, type GroundCuts, type GroundMap } from "./ground-work";
import { groundMaterial } from "./impact-surface";
import type { MapDefinition } from "./map";

/** All that a battlefield's soil is painted from: the map without what stands on it. */
export type PaintedMap = Omit<MapDefinition, "destruction" | "offensive">;
export function paintedMap(map: MapDefinition): PaintedMap {
  // How it is attacked links to other maps by function, which can't cross to a worker.
  const { destruction: _, offensive: _phases, ...rest } = map;
  // Authored craters are read from their numeric grid, not the table it was made from.
  const relief = map.terrain?.relief?.grid ? { ...map.terrain.relief, cuts: {} } : map.terrain?.relief;
  return { ...rest, boxes: [], terrain: map.terrain && { ...map.terrain, relief } };
}

export interface FieldSurvey {
  type: "ground";
  map: PaintedMap;
  ground: GroundMap;
  cuts: GroundCuts;
}
export const surveyField = (map: MapDefinition): FieldSurvey => ({
  type: "ground",
  map: paintedMap(map),
  ground: groundMap(map, craterSoil(groundMaterial(map))),
  cuts: groundCuts(map),
});

/** Patches of ground to shape in one job. `keep`: the ground is as the map has it, so the next battle on it can use them too. */
export interface PatchJob {
  type: "patches";
  keys: readonly string[];
  craters: readonly (readonly Crater[] | undefined)[];
  keep: boolean;
}
const patchesAJob = 24;
export function patchJobs(keys: readonly string[], craters: (key: string) => readonly Crater[] | undefined, keep: boolean) {
  const jobs: PatchJob[] = [];
  for (let i = 0; i < keys.length; i += patchesAJob) {
    const some = keys.slice(i, i + patchesAJob);
    jobs.push({ type: "patches", keys: some, craters: some.map(craters), keep });
  }
  return jobs;
}
