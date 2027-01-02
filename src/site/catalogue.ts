// Every battlefield as the website shows it, from its card. The battlefields
// themselves (src/battlefields.ts) are megabytes of terrain code, and reading
// one lays it out, which used to freeze the page; the website only needs
// these few facts. catalogue.test.ts checks every line against the real maps.
import { factionFor, factions, type FactionId, type Loadout } from "../loadouts";
import { offeredModes } from "../hold-offered";
import { hordeListed } from "../horde/offered";
import { holdSides } from "../hold-sides";
import { mapTraits } from "../map-traits";
import { mapCard, mapCards, type OfferedCard } from "../maps/cards";
import type { MapDefinition } from "../map";
import { classCounts, missionBriefs } from "../missions/brief";
import type { MissionId } from "../missions/types";
import { publicAsset } from "../public-assets";

export type Side = "blue" | "red";
export type ModeId = "default" | "domination" | "orders" | "ctf" | "hold" | "mission";
export interface FieldMode {
  id: ModeId;
  name: string;
  /** One line on how it is won. */
  brief: string;
  /** A co-op mission: a squad on this side against whoever is there, so there is no side or size to pick. */
  mission?: { id: MissionId; side: Side; players: string };
  /** Everybody on one side against the horde (src/horde/), said in place of "32 v 32": no side and no size to pick. */
  alone?: string;
}
export interface Field {
  id: MapDefinition["id"];
  name: string;
  modes: readonly FieldMode[];
  /** The side that attacks in the battlefield's own mode, where it plans an attack. */
  attacker?: Side;
  /** Soldiers a side: the battlefield's own size, and the sizes offered. */
  size: number;
  otherSize?: number;
  ordersSize?: number;
  sizes: readonly number[];
  /** How it runs on a weak computer (src/maps/map-card.ts). */
  weight?: "light" | "heavy";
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
  brief: "One side attacks the flags. The other defends them.",
};
export const holdBrief = "Hold more flags than the enemy.";
const hold = (id: ModeId): FieldMode => ({
  id,
  name: "Domination",
  brief: holdBrief,
});
const flags = (id: ModeId): FieldMode => ({
  id,
  name: "Capture the flag",
  brief: "Steal their flag. Bring it home.",
});
const orders: FieldMode = {
  id: "orders",
  name: "Changing Orders",
  brief: "Hold a flag, blow up a gun, defend a post. Win three orders of five.",
};
const waves: FieldMode = {
  id: "hold",
  name: "Hold the Line",
  brief: "Survive ten waves. Build between them.",
};
const mission = (id: MissionId): FieldMode => ({
  id: "mission",
  name: missionBriefs[id].name,
  brief: missionBriefs[id].line,
  mission: { id, side: "blue", players: missionBriefs[id].players },
});
const horde: FieldMode = {
  id: "default",
  name: "Last stand",
  brief: "Hold out against the dead. Your time is your score.",
  alone: "21 against the dead",
};
const modesOn = (card: OfferedCard): FieldMode[] =>
  offeredModes(card.modes).map((mode, i) => {
    const id = (own: ModeId) => (i === 0 ? "default" : own);
    if (mode === "attack") return attack;
    if (mode === "horde") return horde;
    if (mode === "hold") return waves;
    if (mode === "domination") return hold(id("domination"));
    if (mode === "orders") return orders;
    if (mode === "ctf") return flags(id("ctf"));
    return mission(card.traits.mission!);
  });

// In the order the map of the fronts and the thumbnails show them: the big
// battles first, the small ones after.
const asField = (card: OfferedCard): Field => ({ ...card, sizes: card.sizes ?? [card.size], modes: modesOn(card) });
const placed = mapCards.filter((card) => card.place);
const unlisted = (card: OfferedCard) => "horde" in card.traits && !hordeListed(globalThis.location?.search ?? "");
/** A battlefield on trial, known by its address but on no list. */
const onTrial: readonly Field[] = placed.filter(unlisted).map(asField);
export const fields: readonly Field[] = placed
  .filter((card) => !unlisted(card))
  .sort((a, b) => a.place! - b.place!)
  .map(asField);
/** Those made for phones, which nothing but the phone's page lists (src/phone-visit.ts). */
export const phoneFields: readonly Field[] = mapCards.filter((card) => card.phone).map(asField);

/** Every co-op mission, with the battlefield it is laid over: what the missions page shows. */
export type Mission = { id: MissionId; field: Field; mode: FieldMode & { mission: NonNullable<FieldMode["mission"]> } };
export const missions: readonly Mission[] = fields.flatMap((field) =>
  field.modes.flatMap((mode) => (mode.mission ? [{ id: mode.mission.id, field, mode: { ...mode, mission: mode.mission } }] : [])),
);
export const missionPicture = (id: MissionId) => publicAsset(`previews/mission-${id}.jpg`);
/** The loading screen's large picture of a battlefield or a mission ("mission-<id>"), the same moment as its card's. */
export const coverPicture = (id: string) => publicAsset(`covers/${id}.webp`);

// A first visit opens on the Spring Offensive (Cody, 2026-12-07).
export const firstVisitField = "spring-offensive";
export const fieldById = (id: string | null | undefined) =>
  fields.find((f) => f.id === id) ?? phoneFields.find((f) => f.id === id) ?? onTrial.find((f) => f.id === id);
export const fieldInfo = (field: Pick<Field, "id">) => mapCard(field.id)!;
export const fieldPreview = (field: Pick<Field, "id">) => publicAsset(`previews/${field.id}.jpg`);
export const armyOf = (field: Pick<Field, "id">, side: Side): FactionId => factionFor(field, side);
export const armyName = (field: Pick<Field, "id">, side: Side) => factions[armyOf(field, side)].name;
export const armyCloth = (field: Pick<Field, "id">, side: Side) => factions[armyOf(field, side)].shirt;
export const hasTanks = (field: Pick<Field, "id">) => !!mapTraits(field).tanks;
export const hasRain = (field: Pick<Field, "id">) => !!mapTraits(field).rain;
export const modeOf = (field: Field, id: string | undefined) => field.modes.find((m) => m.id === id) ?? field.modes[0];
/** Whether the class he picks changes anything in this mode (src/missions/brief.ts). */
export const classMatters = (field: Field, mode: ModeId, alone: boolean) => classCounts(modeOf(field, mode).mission?.id, alone);
/** "Attacking" or "Defending" in a planned attack; nothing in the other modes. */
export const roleOf = (field: Field, mode: ModeId, side: Side) =>
  (mode === "default" || mode === "hold") && field.attacker ? (field.attacker === side ? "Attacking" : "Defending") : "";
/** The one side a mode is played from, where it has only one: whoever holds the line, or flies the mission. */
export const onlySide = (field: Field, mode: ModeId): Side | undefined =>
  mode === "hold" ? holdSides[field.id] : (modeOf(field, mode).mission?.side ?? (modeOf(field, mode).alone ? "blue" : undefined));

/** Soldiers a side a mode starts with. */
export const sizeIn = (field: Field, mode: ModeId) =>
  mode === "default" ? field.size : ((mode === "orders" ? field.ordersSize : field.otherSize) ?? field.size);
/** Soldiers a side any mode starts with on a basic computer (src/basic-computer.ts): the smallest battle offered. */
export const lightSize = (field: Field) => Math.min(...field.sizes);
/** What each size is called, by where it stands among the battlefield's sizes. */
export function sizeName(field: Field, size: number, mode: ModeId = "default") {
  if (size === sizeIn(field, mode) && size === Math.max(...field.sizes)) return "Full battle";
  const at = field.sizes.indexOf(size);
  return at === 0 ? "Skirmish" : at === field.sizes.length - 1 ? "Largest" : "Battle";
}

/** Co-op fights with at most this many a side (src/coop/protocol.ts coopMaxTeamSize). */
export const coopLargest = 32;
export const coopSize = (field: Field, mode?: ModeId) => Math.min(coopLargest, mode === "orders" ? sizeIn(field, mode) : field.size);
/** "32 v 32", a handful against the waves, or how many a mission takes. */
export const forces = (mode: FieldMode, size: number) =>
  mode.id === "hold" ? "10 men v ten waves" : (mode.alone ?? mode.mission?.players ?? `${size} v ${size}`);
/** The side the visitor fights on: his choice, where there is one. */
export const sideIn = (field: Field, mode: ModeId, side: Side): Side => onlySide(field, mode) ?? side;
/** Co-op's and the invite link's name for a mode: the battlefield's own is "map". */
export const coopMode = (id: ModeId) => (id === "default" ? "map" : id);

// Where public battles go, round after round (src/coop/protocol.ts battleRotation).
export const publicRotation: readonly Field["id"][] = mapCards
  .filter((card) => card.publicTurn)
  .sort((a, b) => a.publicTurn! - b.publicTurn!)
  .map((card) => card.id);
/** The most players one public battle seats. */
export const publicSeats = 32;
export const squadPlaces = 4;

/** The field as the kit screen reads a map: only these facts of one. */
export const asKitMap = (field: Field) => field as unknown as MapDefinition;

/** Each kit's name and calling, as the kit screen (a larger download) names them. */
export const kitNames: Record<Loadout, { name: string; tagline: string }> = {
  rifleman: { name: "Rifleman", tagline: "Good at everything. Start here" },
  assault: { name: "Assault", tagline: "Shoots fast up close" },
  marksman: { name: "Sniper", tagline: "Kills from far away" },
  periscope: { name: "Periscope sniper", tagline: "Shoots over the trench, unseen" },
  support: { name: "Machine gunner", tagline: "Pins the enemy down" },
  emplacement: { name: "Heavy gunner", tagline: "Sets up a big gun and holds a flag" },
  mortar: { name: "Trench mortar", tagline: "Drops bombs into the next trench" },
  medic: { name: "Medic", tagline: "Heals and saves friends" },
  sapper: { name: "Engineer", tagline: "Builds cover, cuts wire, blows up walls" },
  antiTank: { name: "Anti-tank", tagline: "Stops tanks" },
  spy: { name: "Spy", tagline: "Walks among the enemy in their coat" },
};
