// Every battlefield as the website shows it, written out. The battlefields
// themselves (src/battlefields.ts) are megabytes of terrain code, and reading
// one lays it out, which used to freeze the page; the website only needs
// these few facts. catalogue.test.ts checks every line against the real maps.
import { battlefieldInfo } from "../battlefield-info";
import { factionFor, factions, type FactionId, type Loadout } from "../loadouts";
import { holdSides } from "../hold-sides";
import { mapTraits } from "../map-traits";
import type { MapDefinition } from "../map";
import { missionBriefs } from "../missions/brief";
import type { MissionId } from "../missions/types";
import { publicAsset } from "../public-assets";

export type Side = "blue" | "red";
export type ModeId = "default" | "domination" | "ctf" | "hold" | "mission";
export interface FieldMode {
  id: ModeId;
  name: string;
  /** One line on how it is won. */
  brief: string;
  /** A co-op mission: a squad on this side against whoever is there, so there is no side or size to pick. */
  mission?: { id: MissionId; side: Side; players: string };
}
export interface Field {
  id: MapDefinition["id"];
  name: string;
  modes: readonly FieldMode[];
  /** The side that attacks in the battlefield's own mode, where it plans an attack. */
  attacker?: Side;
  /** Soldiers a side: the battlefield's own size, and the sizes offered. */
  size: number;
  sizes: readonly number[];
  /** What the kit screen asks of a map (src/loadout-picker.ts). */
  artillery?: false;
  gas?: false;
  era?: 1914;
  fort?: true;
  sky?: true;
}

const attack: FieldMode = {
  id: "default",
  name: "Attack and defend",
  brief: "One army storms the line phase by phase. The other holds it.",
};
const hold = (id: ModeId): FieldMode => ({
  id,
  name: "Domination",
  brief: "Every flag at once. Hold more of them for longer than the enemy.",
});
const flags = (id: ModeId): FieldMode => ({
  id,
  name: "Capture the flag",
  brief: "Raid their flag, carry it home, and keep them off yours.",
});
const waves: FieldMode = {
  id: "hold",
  name: "Hold the Line",
  brief: "You, up to three friends and a few comrades against ten growing waves. Build between them.",
};
const mission = (id: MissionId): FieldMode => ({
  id: "mission",
  name: missionBriefs[id].name,
  brief: missionBriefs[id].line,
  mission: { id, side: "blue", players: missionBriefs[id].players },
});
const offensive = [attack, waves, hold("domination"), flags("ctf")];

// In the order the map of the fronts and the thumbnails show them: the big
// battles first, the small ones after.
export const fields: readonly Field[] = [
  {
    id: "spring-offensive",
    name: "Spring Offensive",
    modes: [...offensive, mission("eye-in-the-sky")],
    attacker: "red",
    size: 64,
    sizes: [16, 32, 64],
  },
  { id: "verdun", name: "Verdun sector", modes: offensive, attacker: "red", size: 50, sizes: [12, 25, 50] },
  { id: "trenches", name: "Ypres", modes: offensive, attacker: "blue", size: 50, sizes: [12, 25, 50] },
  {
    id: "gallipoli",
    name: "Gallipoli",
    modes: [attack, waves, hold("domination")],
    attacker: "blue",
    size: 50,
    sizes: [16, 32, 50, 64],
    gas: false,
  },
  {
    id: "village",
    name: "Nimy, Mons 1914",
    modes: offensive,
    attacker: "red",
    size: 50,
    sizes: [12, 25, 50],
    gas: false,
    era: 1914,
  },
  {
    id: "night-raid",
    name: "Ypres at night",
    modes: [hold("default"), flags("ctf"), mission("lights-out")],
    size: 50,
    sizes: [12, 25, 50],
  },
  { id: "sawmill", name: "Sawmill Valley", modes: [flags("default")], size: 8, sizes: [8, 12, 16], artillery: false },
  { id: "railhead", name: "Railhead", modes: [hold("default"), flags("ctf")], size: 6, sizes: [6, 10], artillery: false },
  { id: "fort-vaux", name: "Fort Vaux", modes: [hold("default")], size: 6, sizes: [4, 6], artillery: false, gas: false, fort: true },
  {
    id: "flanders-sky",
    name: "The air over Flanders",
    modes: [mission("dawn-patrol")],
    size: 2,
    sizes: [2],
    artillery: false,
    gas: false,
    sky: true,
  },
  { id: "zeppelin", name: "Zeppelin", modes: [hold("default"), mission("airship")], size: 8, sizes: [5, 8], artillery: false, sky: true },
];

/** Every co-op mission, with the battlefield it is laid over: what the missions page shows. */
export type Mission = { id: MissionId; field: Field; mode: FieldMode & { mission: NonNullable<FieldMode["mission"]> } };
export const missions: readonly Mission[] = fields.flatMap((field) =>
  field.modes.flatMap((mode) => (mode.mission ? [{ id: mode.mission.id, field, mode: { ...mode, mission: mode.mission } }] : [])),
);
export const missionPicture = (id: MissionId) => publicAsset(`previews/mission-${id}.jpg`);

// A first visit opens on the Spring Offensive (Cody, 2026-12-07).
export const firstVisitField = "spring-offensive";
export const fieldById = (id: string | null | undefined) => fields.find((f) => f.id === id);
export const fieldInfo = (field: Pick<Field, "id">) =>
  (battlefieldInfo as Record<string, { setting: string; factions: string; description: string }>)[field.id];
export const fieldPreview = (field: Pick<Field, "id">) => publicAsset(`previews/${field.id}.jpg`);
export const armyOf = (field: Pick<Field, "id">, side: Side): FactionId => factionFor(field, side);
export const armyName = (field: Pick<Field, "id">, side: Side) => factions[armyOf(field, side)].name;
export const armyCloth = (field: Pick<Field, "id">, side: Side) => factions[armyOf(field, side)].shirt;
export const hasTanks = (field: Pick<Field, "id">) => !!mapTraits(field).tanks;
export const hasRain = (field: Pick<Field, "id">) => !!mapTraits(field).rain;
export const modeOf = (field: Field, id: string | undefined) => field.modes.find((m) => m.id === id) ?? field.modes[0];
/** "Attacking" or "Defending" in a planned attack; nothing in the other modes. */
export const roleOf = (field: Field, mode: ModeId, side: Side) =>
  (mode === "default" || mode === "hold") && field.attacker ? (field.attacker === side ? "Attacking" : "Defending") : "";
/** The one side a mode is played from, where it has only one: whoever holds the line, or flies the mission. */
export const onlySide = (field: Field, mode: ModeId): Side | undefined =>
  mode === "hold" ? holdSides[field.id] : modeOf(field, mode).mission?.side;

/** What each size is called, by where it stands among the battlefield's sizes. */
export function sizeName(field: Field, size: number) {
  if (size === field.size && size === Math.max(...field.sizes)) return "Full battle";
  const at = field.sizes.indexOf(size);
  return at === 0 ? "Skirmish" : at === field.sizes.length - 1 ? "Largest" : "Battle";
}

/** Co-op fights with at most this many a side (src/coop/protocol.ts coopMaxTeamSize). */
export const coopLargest = 32;
export const coopSize = (field: Field) => Math.min(coopLargest, field.size);
/** "32 v 32", a handful against the waves, or how many a mission takes. */
export const forces = (mode: FieldMode, size: number) =>
  mode.id === "hold" ? "10 men v ten waves" : (mode.mission?.players ?? `${size} v ${size}`);
/** The side the visitor fights on: his choice, where there is one. */
export const sideIn = (field: Field, mode: ModeId, side: Side): Side => onlySide(field, mode) ?? side;
/** Co-op's and the invite link's name for a mode: the battlefield's own is "map". */
export const coopMode = (id: ModeId) => (id === "default" ? "map" : id);

// Where public battles go, round after round (src/coop/protocol.ts battleRotation).
export const publicRotation: readonly Field["id"][] = [
  "spring-offensive",
  "trenches",
  "verdun",
  "gallipoli",
  "village",
  "night-raid",
  "sawmill",
  "railhead",
];
/** The most players one public battle seats. */
export const publicSeats = 32;
export const squadPlaces = 4;

/** The field as the kit screen reads a map: only these facts of one. */
export const asKitMap = (field: Field) => field as unknown as MapDefinition;

/** Each kit's name and calling, as the kit screen (a larger download) names them. */
export const kitNames: Record<Loadout, { name: string; tagline: string }> = {
  rifleman: { name: "Rifleman", tagline: "Takes and clears trenches" },
  marksman: { name: "Sniper", tagline: "Kills and marks from far off" },
  periscope: { name: "Periscope sniper", tagline: "Fires over the parapet unseen" },
  support: { name: "Machine gunner", tagline: "Pins the enemy down" },
  emplacement: { name: "Emplacement gunner", tagline: "Holds a sector with a mounted gun" },
  mortar: { name: "Trench mortar", tagline: "Drops bombs into the next trench" },
  medic: { name: "Stretcher bearer", tagline: "Gets the wounded back into the fight" },
  sapper: { name: "Sapper", tagline: "Opens the way through wire and walls" },
  antiTank: { name: "Anti-tank", tagline: "Stops tanks" },
};
