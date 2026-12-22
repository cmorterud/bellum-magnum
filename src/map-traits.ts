// What each battlefield turns on, in one table. Shared code (the simulation,
// bot AI, rendering, the page) asks a map's traits instead of checking its id,
// so a new battlefield opts into rules and content kits by adding a row here,
// and no shared file needs to know map names. `npm run check:map-ids` fails
// when a shared file compares a map id again.
//
// Traits are read from the id alone, so they work on a lazy map
// (src/lazy-map.ts) without building it.
import type { FactionId } from "./loadouts";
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
  /** Scoped rifles are issued at the sniper perches (src/issued-kits.ts). */
  scopedPerches?: true;
  /** The co-op mission laid over this battlefield (src/missions/). */
  mission?: import("./missions/types").MissionId;
  /** ...and nothing else is played on it. */
  missionOnly?: true;
  /** Fought from aeroplanes over the country of src/flight/. */
  flight?: true;
  /** Only capture the flag is fought here. */
  ctfOnly?: true;
  /** The match intro's landmark: the tallest box whose id starts with `boxes`. */
  landmark?: { boxes: string; label: string };
  /** What lies about on the open ground (src/field-dressing.ts). */
  country?: FieldDressing;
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
  | "training-camp";

const traits: Record<string, MapTraits> = {
  "test-yard": {
    testRange: true,
    armies: { blue: "trainingBlue", red: "trainingRed" },
    mortars: false,
    landmark: { boxes: "", label: "THE WORKS" },
  },
  training: { practice: true, armies: { blue: "british", red: "german" }, mortars: false, dressing: ["training-camp"] },
  trenches: {
    armies: { blue: "british", red: "german" },
    ground: "mud",
    brick: true,
    tanks: true,
    rain: true,
    front: true,
    trenchSpawns: true,
    dressing: ["ypres-ground", "ypres-field"],
  },
  "night-raid": {
    armies: { blue: "british", red: "german" },
    ground: "mud",
    brick: true,
    front: true,
    trenchSpawns: true,
    dressing: ["ypres-ground"],
    mission: "lights-out",
  },
  "spring-offensive": {
    armies: { blue: "british", red: "german" },
    ground: "chalk",
    brick: true,
    mission: "eye-in-the-sky",
    tanks: true,
    front: true,
    coverPosts: true,
    country: "old-battlefield",
    landmark: { boxes: "so-church-tower", label: "THE CHURCH" },
  },
  verdun: {
    armies: { blue: "french", red: "german" },
    phosgene: true,
    gasPools: true,
    lightShafts: true,
    front: true,
    trenchSpawns: true,
    coverPosts: true,
    country: "shelled-wood",
    dressing: ["verdun-relief", "verdun-backdrop", "verdun-trench-signs"],
  },
  gallipoli: {
    armies: { blue: "anzac", red: "ottoman" },
    ground: "sand",
    gully: true,
    front: true,
    coverPosts: true,
    dressing: ["gallipoli-scrub", "heat-and-sea"],
  },
  village: {
    armies: { blue: "british", red: "german" },
    front: true,
    coverPosts: true,
    country: "harvest-village",
    landmark: { boxes: "village-church-tower", label: "NIMY CHURCH" },
    dressing: ["village-outdoors"],
  },
  sawmill: {
    armies: { blue: "french", red: "german" },
    mortars: false,
    coverPosts: true,
    scopedPerches: true,
    ctfOnly: true,
    country: "mountain-valley",
    landmark: { boxes: "kit-mill-", label: "THE SAWMILL" },
  },
  "fort-vaux": { armies: { blue: "french", red: "german" }, ground: "stone", coverPosts: true },
  zeppelin: { armies: { blue: "french", red: "german" }, ground: "metal", coverPosts: true, mission: "airship" },
  "flanders-sky": { armies: { blue: "british", red: "german" }, mission: "dawn-patrol", missionOnly: true, flight: true },
  railhead: { armies: { blue: "british", red: "german" }, brick: true, dressing: ["railhead-yard"] },
};

const none: MapTraits = { armies: { blue: "british", red: "german" } };

/** A battlefield's traits; an unknown id (a test or editor map) has none. */
export const mapTraits = (map: { id: string }): MapTraits => traits[map.id] ?? none;
export const dressed = (map: { id: string }, kit: Dressing) => !!mapTraits(map).dressing?.includes(kit);
/** Ids of the battlefields with a trait, for tests and tools. */
export const mapsWith = (pick: (t: MapTraits) => unknown) => Object.keys(traits).filter((id) => pick(traits[id]));
