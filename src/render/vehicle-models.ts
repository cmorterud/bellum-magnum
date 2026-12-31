// Vehicles made in Blender (art/). A battle's are asked for as it starts to be
// built, and nothing waits for them. Each is settled the first time it is
// needed: come by then, whole and wrecked, or drawn as the shape made in code
// until the next battle. So nothing changes shape before a player's eyes, and
// the warm-up makes every mesh.
import { fieldGunFor } from "../field-gun-stats";
import type { GlbPart } from "../glb-read";
import { factionFor } from "../loadouts";
import type { MapDefinition } from "../map";
import { mapTraits } from "../map-traits";
import { askForModel, blenderShown, modelHere } from "../model-files";
import { fieldsTanks, supportsTanks, tankModelFor, type TankModel } from "../tanks";

export interface VehicleModel {
  whole: ReadonlyMap<string, GlbPart>;
  wreck: GlbPart;
}

export const tankFiles: Record<TankModel, string> = { "mark-iv": "mark_iv", a7v: "a7v", "saint-chamond": "saint_chamond" };

/** The vehicles a battlefield may show, by their files in public/models. */
export function vehiclesOf(map: MapDefinition): Set<string> {
  const names = new Set<string>(),
    teams = ["blue", "red"] as const;
  for (const team of teams) if (fieldsTanks(map, team)) names.add(tankFiles[tankModelFor(map, team).model]);
  for (const { model } of map.derelicts ?? []) names.add(tankFiles[model]);
  // Anti-tank guns, and those knocked out in an earlier fight.
  if (supportsTanks(map) || Object.values(map.destruction?.objects ?? {}).some((o) => o.original.kind === "gun"))
    for (const team of teams) names.add(fieldGunFor(factionFor(map, team)));
  for (const { solo } of map.motorcycles ?? []) names.add(solo ? "motorcycle" : "patrol_car");
  return names;
}

/** The aeroplanes that players fly, or fight close by, in a mission: these have no wreck. */
export function aeroplanesOf(map: MapDefinition): string[] {
  if (mapTraits(map).flight) return ["bristol_flown", "scout_albatros", "scout_black", "scout_triplane", "scout_brother"];
  return map.zeppelin && map.mission ? ["bristol_french"] : [];
}

const settled = new Map<string, VehicleModel | undefined>(),
  aloft = new Map<string, ReadonlyMap<string, GlbPart> | undefined>();
const byGroup = (parts: readonly GlbPart[]) => new Map(parts.map((part) => [part.group, part]));

const askFor = (name: string) => Promise.all([askForModel(name), askForModel(`${name}_wreck`)]);

/** A new battle: what the last one wore no longer counts. */
export function askForVehicles(map: MapDefinition) {
  settled.clear();
  aloft.clear();
  if (!blenderShown("vehicles")) return;
  for (const name of vehiclesOf(map)) void askFor(name);
  for (const name of aeroplanesOf(map)) void askForModel(name);
}

/** The vehicle, or undefined for the shape made in code: the same answer all battle long. */
export function vehicleModel(name: string): VehicleModel | undefined {
  if (!settled.has(name)) {
    const whole = blenderShown("vehicles") ? modelHere(name) : undefined,
      wreck = whole && modelHere(`${name}_wreck`)?.[0];
    settled.set(name, whole && wreck && { whole: byGroup(whole), wreck });
  }
  return settled.get(name);
}

/** One of `aeroplanesOf`, by the groups of its script in art/: settled the first time, as a vehicle is. */
export function aeroplaneModel(name: string): ReadonlyMap<string, GlbPart> | undefined {
  if (!aloft.has(name)) {
    const parts = blenderShown("vehicles") ? modelHere(name) : undefined;
    aloft.set(name, parts && byGroup(parts));
  }
  return aloft.get(name);
}

const patient = (coming: Promise<unknown>, ms: number) => Promise.race([coming, new Promise((late) => setTimeout(late, ms))]);

/** One that only some players ever see: asked for now, and waited for a little. */
export const fetchVehicle = (name: string, patienceMs = 5000): Promise<unknown> | undefined =>
  blenderShown("vehicles") ? patient(askFor(name), patienceMs) : undefined;

/** A mission's aeroplanes, on their way since the battle began to be built: waited for a little. */
export const fetchAeroplanes = (map: MapDefinition, patienceMs = 5000): Promise<unknown> | undefined =>
  blenderShown("vehicles") ? patient(Promise.all(aeroplanesOf(map).map(askForModel)), patienceMs) : undefined;
