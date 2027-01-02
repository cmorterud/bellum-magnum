// What each battlefield turns on, from src/maps/<id>/traits.ts. Shared code (the simulation,
// bot AI, rendering, the page) asks a map's traits instead of checking its id,
// so a new battlefield opts into rules and content kits there,
// and no shared file needs to know map names. `npm run check:map-ids` fails
// when a shared file compares a map id again.
//
// Traits are read from the id alone, so they work on a lazy map
// (src/lazy-map.ts) without building it.
import type { FactionId } from "./loadouts";
import type { MapDefinition } from "./map";
import { traitsById } from "./maps/traits";
import type { ImpactMaterial } from "./impact-surface";

export interface MapTraits {
  /** The training depot: no match clock, score limit, wounds or ambient guns; its own camp, kit and tank range. */
  practice?: true;
  /** The graybox test range: no trenches, ambient shelling or flamethrowers; training armies and kit; not offered on the landing. */
  testRange?: true;
  /** The armies on each side. */
  armies: { blue: FactionId; red: FactionId };
  /** The open ground's impact material (default earth). */
  ground?: Extract<ImpactMaterial, "chalk" | "sand" | "mud" | "stone" | "metal">;
  /** Ruins and walls are brick (Flanders and Picardy farms) rather than stone. */
  brick?: true;
  /** Tanks may be crewed in a match. */
  tanks?: true;
  /** Support may take the trench mortar (also needs artillery and a post-1914 date). */
  mortars?: false;
  /** Rain can fall (src/weather.ts). */
  rain?: true;
  /** Where a machine-gun car a side stands on the attack (src/gun-cars.ts). */
  gunCars?: import("./gun-cars").GunCarPlan;
  /** Jobs to do at its flags in place of standing in the ring, while that is on trial (src/flag-jobs.ts). */
  flagJobs?: (map: MapDefinition, everyLane?: boolean) => import("./flag-job-state").FlagJobsPlan;
  /** Morning fog that hides men (src/morning-fog.ts): where it starts and ends at the whistle and once it has lifted, metres, and how long it takes to lift. */
  fog?: { from: { start: number; end: number }; to: { start: number; end: number }; seconds: number };
  /** The gas shells are phosgene, not mustard (names and colour only). */
  phosgene?: true;
  /** Gas sinks into the lowest authored ground. */
  gasPools?: true;
  /** Volumetric light shafts on by default. */
  lightShafts?: true;
  /** Gunfire echoes as in a gully (src/gun-voices.ts). */
  gully?: true;
  /** Each side holds a front: spawns spread along it (src/spawn-front.ts). */
  front?: true;
  /** ...and comes up out of its own trenches. */
  trenchSpawns?: true;
  /** Bots pick individual cover posts round a flag (src/village-tactics.ts). */
  coverPosts?: true;
  /** A town: bots go through the houses and yards, and clear houses in pairs (src/house-fighting.ts). */
  houseToHouse?: true;
  /** Scoped rifles are issued at the sniper perches (src/issued-kits.ts). */
  scopedPerches?: true;
  /** The co-op mission laid over this battlefield (src/missions/). */
  mission?: import("./missions/types").MissionId;
  /** ...and nothing else is played on it. */
  missionOnly?: true;
  /** No water stands in its shell holes. */
  dry?: true;
  /** Goes in silence: no whistle and no yell as the match starts. */
  quietStart?: true;
  /** Ridden over on horseback (src/cavalry/). */
  cavalry?: true;
  /** Fought from aeroplanes over the country of src/flight/. */
  flight?: true;
  /** Where a newcomer needs it easier than Easy: the enemy is greener still in his first battles (src/green-enemy.ts). */
  gentleStart?: true;
  /** Bots build nothing here: it would stand in a newcomer's way (src/bot-engineer.ts). */
  botsBuildNothing?: true;
  /** Only capture the flag is fought here. */
  ctfOnly?: true;
  /** The match intro's landmark: the tallest box whose id starts with `boxes`. */
  landmark?: { boxes: string; label: string };
  /** What lies about on the open ground (src/field-dressing.ts). */
  country?: FieldDressing;
  /** The lines held one after another in Last Trench (src/horde/plan.ts), and the sandbag walls of those with no trench. */
  horde?: readonly { name: string; x: number; z: number; walls?: readonly { x: number; z: number }[] }[];
  /** Content kits laid over the battlefield. */
  dressing?: readonly Dressing[];
}

export type FieldDressing = "harvest-village" | "old-battlefield" | "shelled-wood" | "mountain-valley";

export type Dressing =
  | "ypres-ground"
  | "ypres-field"
  | "verdun-relief"
  | "verdun-backdrop"
  | "verdun-trench-signs"
  | "gallipoli-scrub"
  | "heat-and-sea"
  | "village-outdoors"
  | "railhead-yard"
  | "training-camp"
  | "beersheba-town";

const traits: Record<string, MapTraits | undefined> = traitsById;

const none: MapTraits = { armies: { blue: "british", red: "german" } };

/** A battlefield's traits; an unknown id (a test or editor map) has none. */
export const mapTraits = (map: { id: string }): MapTraits => traits[map.id] ?? none;
export const dressed = (map: { id: string }, kit: Dressing) => !!mapTraits(map).dressing?.includes(kit);
/** Ids of the battlefields with a trait, for tests and tools. */
export const mapsWith = (pick: (t: MapTraits) => unknown) => Object.keys(traits).filter((id) => pick(traits[id]!));
