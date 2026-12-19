import { shellKinds, type ShellKind } from "../shell-kinds";
import { heldPosition } from "../lag-compensation";
import type { DestructionChange } from "../destruction";
import type { Emplacement } from "../emplacements";
import { loadoutIds, type Loadout } from "../loadouts";
import type { MapDefinition } from "../map";
import type { Game } from "../simulation";
import { resolveTeamSize } from "../combat-rules";
import { difficulties, type Event, type Difficulty, type Team } from "../sim-types";
import { idle, type Command } from "../command";
import type { V3 } from "../engine/vec";
import { supportsTanks } from "../tanks";
import { supportsRain } from "../weather";
import { dropShape, type DroppedWeapon } from "../weapon-drops";
import type { LocalSoldierSnapshot, SoldierSnapshot } from "./soldier-snapshot";
import type { SpotMark } from "../spotting";
import { isReportReason, type ReportReason, type VoteView } from "./fair-play";

// 20: bayonet lunge, one-thrust kills and rewound melee contact (src/melee.ts).
// 21: the squad leader picks the next battlefield after a round ("next"), the
// rematch message carries it, and lobbies hear who is in the squad ("squad").
// 22: a co-op room picks its mode (CoopSetup.mode), and snapshots carry capture the flag.
// 23: the squad musters before the first round: players ready up ("ready"),
// the leader sets the match and lists the squad ("listed"), and the squad and
// rematch messages carry every seat's kit, readiness, the setup and the listing.
// 24: soldiers' hot fields go only when they change (null = gone); copies carry every soldier whole.
// 25: field guns on the tank maps (src/field-guns.ts): Emplacement.field,
// field-gun shells among the tank shells, and Command.shell.
// 28: destruction changes carry the round hole a blast broke through walls
// (DestructionChange.breaks, src/wall-holes.ts); clients make the same remnants.
// 29: Sawmill's run vehicle is a patrol car: Command.drive.toward (drive where
// you look), Sidecar.air/climb (airborne over crests), the 360° pedestal gun.
// 30: the patrol car slides through fast turns (Sidecar.slip) and runs faster.
// 31: the patrol car slides down hillsides too steep to cross and rides clear of rising ground.
// 33: public battles (and Command.deploy: where a dead player comes back, a squadmate included) (CoopSetup.public, pb- rooms) seat up to 32 players, split between the sides.
// 32: objects and lists in a snapshot (tanks, field guns, artillery...) go as
// nested changes (WireSnapshot.patch), and tanks no longer carry their bot's plans.
// 34: soldiers by relevance (src/coop/soldier-relay.ts): far soldiers go less
// often, each player's own; a soldier left out of a snapshot is held.
// 35: classes (src/soldier-classes.ts): a sniper's hit marks the man (Soldier.marked), and grenades per class.
// 36: fair play (src/coop/fair-play.ts): input step budget, reports and vote-kick.
// 37: field glasses (src/field-glasses.ts): Command.artillery.ranging calls a
// ranging round; the snapshot's artillery carries each side's spotting, and
// each player's own soldier carries shell shock (src/shell-shock.ts);
// Command.artillery.shell fires shrapnel or smoke (src/shell-kinds.ts).
// 38: gunners' ammunition boxes ("resupplied") and sappers' wire cutting
// ("wireCut", Soldier.wireCut) and bundled charges (Grenade.kind "charge").
// 39: snipers' loophole plates (src/loophole-plate.ts): Soldier.plateLaid and
// "plate" destruction changes carrying their pieces as shapes.
export const coopProtocol = 39;
export const coopTickRate = 30;
export const snapshotTicks = 1;
export const reconnectMs = 30_000;
export const saluteCooldownTicks = 4 * coopTickRate;
export const saluteVisibleTicks = 3 * coopTickRate;
export const rallyCooldownTicks = 5 * coopTickRate;
export const rallyVisibleTicks = 8 * coopTickRate;
// Up to four people fight in a squad's room. A round starts once two have
// joined; the others can join it at any time, taking over a bot of their side
// where it stands, and a seat left empty goes back to its bot. A public battle
// (CoopSetup.public) seats up to coopBattleSeats, alternate seats on each side.
// A seat is its soldier's id.
export const coopSquadSeats = 4;
export const coopBattleSeats = 32;
export const coopSeats: readonly number[] = Array.from({ length: coopBattleSeats }, (_, seat) => seat);
export const squadSeats = coopSeats.slice(0, coopSquadSeats);
export type Seat = number;
export const coopStartPlayers = 2;
// Idle detection: a connected player whose inputs change nothing (no move,
// look, press or kit change) is warned after a minute, and after 90 seconds
// a bot takes their soldier and the seat is freed for someone else.
export const coopIdleWarnMs = 60_000;
export const coopIdleKickMs = 90_000;
export const isSeat = (value: unknown): value is Seat =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) < coopBattleSeats;
export const roomPattern = /^[A-Za-z0-9_-]{1,64}$/;

// Every battlefield but the Training Grounds can be fought in co-op, in the
// map's own mode (attack and defend where it plans one, else domination).
// Names only: src/coop/maps.ts loads the maps themselves.
export const coopMapNames = {
  "fort-vaux": "Fort Vaux",
  zeppelin: "Zeppelin",
  trenches: "Ypres",
  "night-raid": "Ypres at night",
  village: "Nimy, Mons 1914",
  verdun: "Verdun sector",
  "spring-offensive": "Spring Offensive",
  gallipoli: "Gallipoli",
  headland: "Lighthouse point",
  sawmill: "Sawmill Valley",
  railhead: "Railhead",
} as const;
export type CoopMapId = keyof typeof coopMapNames;
export const coopMapIds = Object.keys(coopMapNames) as CoopMapId[];
export const defaultCoopMapId: CoopMapId = "fort-vaux";
export const isCoopMap = (id: unknown): id is CoopMapId => coopMapIds.includes(id as CoopMapId);
// The Worker runs the whole battle for every player, and every soldier goes
// to every screen 30 times a second. Full snapshots at 32 a side sent ~550
// KB/s to each player and one link backed up to 500 KB (2026-12-13); with
// only changed fields on the wire (protocol 24) a 16-a-side Spring room ran
// ~200-260 KB/s with nothing queued, and a backed-up socket now skips stale
// snapshots, so co-op fronts fight 32 a side again.
export const coopMaxTeamSize = 32;
export const coopTeamSize = (map: MapDefinition) => Math.min(coopMaxTeamSize, resolveTeamSize(map));
// What the first player in a room chose on the briefing; the room plays it.
// side: the army both players fight for (the map's first army is blue).
// difficulty: how well every bot in the room fights, both armies alike. A
// client from before it was offered sends none and gets Regular.
// mode: "map" plays the battlefield's own mode (attack and defend where it
// plans one), "domination" plain domination, "ctf" capture the flag where the
// map lays it out; the Worker settles a mode the map can't play to "map".
export const coopModes = ["map", "domination", "ctf"] as const;
export type CoopMode = (typeof coopModes)[number];
export const readCoopMode = (value: unknown): CoopMode => (coopModes.includes(value as CoopMode) ? (value as CoopMode) : "map");
// versus: the squad splits, friends fighting each other: Players 2 and 4
// (seats 1 and 3) take the other side (seatSide). side stays the leader's.
// public: a public battle (a pb- room, src/coop/squads.ts): strangers on both
// sides, always split (versus), no leader; the room picks the next battlefield.
export type CoopSetup = {
  map: CoopMapId;
  tanks: boolean;
  rain: boolean;
  side: Team;
  difficulty: Difficulty;
  mode: CoopMode;
  versus?: true;
  public?: true;
};
export const readDifficulty = (value: unknown): Difficulty =>
  difficulties.includes(value as Difficulty) ? (value as Difficulty) : "regular";
export function coopSetup(
  map: CoopMapId,
  tanks: boolean,
  rain: boolean,
  side: Team = "blue",
  difficulty: Difficulty = "regular",
  mode: CoopMode = "map",
  versus = false,
): CoopSetup {
  return {
    map,
    tanks: tanks && supportsTanks({ id: map }),
    rain: rain && supportsRain({ id: map }),
    side,
    difficulty: readDifficulty(difficulty),
    mode: readCoopMode(mode),
    ...(versus ? { versus: true as const } : {}),
  };
}
/** A public battle on this battlefield: both sides split between strangers, bots in every empty seat. */
export const battleSetup = (map: CoopMapId, side: Team = "blue"): CoopSetup => ({
  ...coopSetup(map, true, true, side, "regular", "map", true),
  public: true,
});
// The battlefields a public battle moves through, one after another. The two
// six-a-side interiors seat too few strangers to be worth the wait.
export const battleRotation: readonly CoopMapId[] = [
  "spring-offensive",
  "trenches",
  "verdun",
  "gallipoli",
  "village",
  "night-raid",
  "sawmill",
  "headland",
  "railhead",
];
/** Where a public battle fights after this one. */
export function nextBattle(last: Pick<CoopSetup, "map" | "side">): CoopSetup {
  const at = battleRotation.indexOf(last.map);
  return battleSetup(battleRotation[(at + 1) % battleRotation.length], last.side);
}
/** How many players a room seats: a squad's four, or a public battle's, at most every soldier on the field. */
export const roomSeats = (setup: Pick<CoopSetup, "public">, teamSize: number) =>
  setup.public ? Math.min(coopBattleSeats, 2 * teamSize) : coopSquadSeats;
/** The side a seat fights on: the leader's, or the other one for Players 2 and 4 in a split squad. */
export const seatSide = (setup: Pick<CoopSetup, "side" | "versus">, seat: number): Team =>
  setup.versus && seat % 2 === 1 ? (setup.side === "blue" ? "red" : "blue") : setup.side;
/** Each seat's side, for Game's humanSides, in a split squad. */
export const seatSides = (setup: Pick<CoopSetup, "side" | "versus" | "public">) =>
  setup.versus
    ? (Object.fromEntries((setup.public ? coopSeats : squadSeats).map((seat) => [seat, seatSide(setup, seat)])) as Partial<
        Record<number, Team>
      >)
    : undefined;

// Includes authored collision, spawns, sectors and geometry in the handshake.
// Taken once per map object, before a game runs on it: a battle fills in
// parts of its map (capture the flag's, for one), and one battlefield's
// modes are different objects under the same id.
const revisions = new WeakMap<MapDefinition, string>();
export function coopMapRevision(map: MapDefinition) {
  let revision = revisions.get(map);
  if (revision) return revision;
  let hash = 2166136261;
  // Numbers to a ten-thousandth: maps are built with Math.sin, Math.pow and
  // the like, whose last bits differ between engines, so Safari's exact
  // numbers never matched the Worker's and every Safari player was told
  // they had "a different game version" (2026-12-19).
  const authoredMap = JSON.stringify(map, (_key, value) => (typeof value === "number" ? Math.round(value * 1e4) / 1e4 : value));
  for (let i = 0; i < authoredMap.length; i++) hash = Math.imul(hash ^ authoredMap.charCodeAt(i), 16777619);
  revisions.set(map, (revision = (hash >>> 0).toString(16)));
  return revision;
}

// listed: the player chose "Open squad", so a room they start goes on the
// quick-join list (src/coop/squads.ts). Only the room's first player decides.
// playing: a resume from a player who was already in a round, so a room that
// restarted (and forgot it) starts a fresh round for them at once.
export type Join = {
  type: "join";
  version: number;
  mapRevision: string;
  kit: Loadout;
  resume?: string;
  setup: CoopSetup;
  listed?: true;
  playing?: true;
};
// ping: the sender's measured input round trip in ms, sent now and then so
// each player can see the other's connection.
// view: the server tick, to a tenth, the sender's screen was drawing when
// this input was taken; the room judges their shots there (src/lag-compensation.ts).
// profile: the sender is recording a profile (src/coop/net-profile.ts), so the
// room adds its own numbers to that player's snapshots once a second.
// spot: the Spot key, pressed this tick (src/spotting.ts).
export type Input = {
  type: "input";
  sequence: number;
  command: Command;
  salute?: true;
  rally?: true;
  spot?: true;
  ping?: number;
  view?: number;
  profile?: true;
};
export type RallyPoint = { tick: number; at: V3; beckon?: true };
export type RoundInput = Input & { round: number };
export type Rematch = { type: "rematch"; round: number; kit: Loadout | null };
// After a round, the squad leader (the player in the lowest seat) picks where
// the squad fights next: another battlefield, side or bot difficulty.
// round: 0 before the first round, while the squad musters.
export type NextBattle = { type: "next"; round: number; setup: CoopSetup };
// Before the first round: ready (kit) or not (null). The round starts once
// every player in the squad is ready.
export type MusterReady = { type: "ready"; kit: Loadout | null };
// The squad leader lists the squad on the open squads board, or takes it off.
export type SquadListed = { type: "listed"; listed: boolean };
// Public battles only (src/coop/fair-play.ts): report another player, which
// calls a vote on removing them (or counts as a yes in the one running), and
// answer the running vote.
export type ReportPlayer = { type: "report"; seat: Seat; reason: ReportReason };
export type CastVote = { type: "vote"; yes: boolean };
/** The squad leader: the player in the lowest seat with someone in it. */
export const squadLeader = (seated: Presence) => coopSeats.find((seat) => seated[seat]);
/** Presence or pings with the empty seats past the last one in use left off: a squad sends four, not thirty-two. */
export const trimSeats = <T>(list: readonly T[]) => {
  let end = list.length;
  while (end > coopSquadSeats && !list[end - 1]) end--;
  return list.slice(0, end);
};
// One entry per seat (coopSeats).
export type Presence = readonly boolean[];
export type Pings = readonly (number | null)[];
export const maxReportedPing = 9999;
export type Snapshot = Pick<
  Game,
  | "tick"
  | "duration"
  | "phase"
  | "winner"
  | "sectors"
  | "scores"
  | "projectiles"
  | "grenades"
  | "smokeClouds"
  | "charges"
  | "flames"
  | "gas"
  | "mortars"
  | "reinforcements"
  | "stretchers"
  | "flares"
  | "fires"
  | "offensive"
  | "rainSince"
  | "standTo"
  | "ctf"
> & {
  setup: CoopSetup;
  teamSize: number;
  // Fallen weapons without their physics; a resting one without last tick's pose.
  weaponDrops: { list: WireDrop[]; sequence: number };
  emplacements: [number, Emplacement][];
  // The parts of these the screens draw; their callbacks and timers stay on the server.
  tanks: Pick<Game["tanks"], "list" | "shells">;
  // Motorcycles (src/sidecar.ts): where each is, who rides it, its gun.
  sidecars: Pick<Game["sidecars"], "list">;
  artillery: Pick<Game["artillery"], "readyAt" | "missions" | "shells" | "reports" | "boundary" | "spotting">;
  // The newest destruction revision; changes arrive as destruction events.
  world: number;
  players: SoldierSnapshot[];
  // The seats with a player in them now, in seat order; the rest are bots.
  humans: readonly number[];
  // Per seat.
  salutes: readonly number[];
  rallies: readonly (RallyPoint | null)[];
  // Each seat's spot while it shows (src/spotting.ts); every screen shows only its squad's.
  spots?: readonly (SpotMark | null)[];
};
export type WireDrop = Omit<DroppedWeapon, "previous" | "velocity" | "quiet" | "local"> & { previous?: DroppedWeapon["previous"] };
export function wireDrop({ previous, velocity: _velocity, quiet: _quiet, local: _local, ...drop }: DroppedWeapon): WireDrop {
  return drop.resting ? drop : { ...drop, previous };
}
const still = (): V3 => ({ x: 0, y: 0, z: 0 });
export function readDrop(drop: WireDrop): DroppedWeapon {
  return {
    ...drop,
    previous: drop.previous ?? drop.points,
    velocity: [still(), still(), still()],
    quiet: 0,
    local: dropShape(drop.weapon.kind, drop.weapon.id),
  };
}
// The room's last second, measured on the Worker (src/coop/room-stats.ts).
// A Worker's clock stands still while code runs, so this counts ticks and
// timer gaps rather than timing the simulation: a room short of CPU shows
// fewer ticks, bigger catch-up bursts and a growing backlog.
export type RoomStats = {
  windowMs: number;
  ticks: number;
  publishes: number;
  // Ticks owed after the timer ran (0 when on time) and the most run in one go.
  behindMax: number;
  burstMax: number;
  // Longest wait between timer callbacks; they're due every 33 ms.
  timerGapMaxMs: number;
  lateTimers: number;
  snapshotBytes: { mean: number; max: number };
  historyBytes: number;
  // Per seat: inputs received, inputs folded together (a backlog), the
  // deepest backlog and the most bytes the socket held unsent.
  inputs: number[];
  folded: number[];
  backlogMax: number[];
  bufferedMax: number[];
  soldiers: number;
  projectiles: number;
  events: number;
};
// What seldom changes goes out only when it does, and each client keeps the
// last copy: a soldier's side, kit, weapon, score and wounds (his "card"), and
// a fallen weapon once it lies still. At 32 a side on Spring Offensive these
// were about 60% of every snapshot. A player who joins again gets every copy.
export const cardKeys = [
  "team",
  "teamIndex",
  "faction",
  "loadout",
  "unarmed",
  "weapon",
  "weaponId",
  "weaponChange",
  "equippedSlot",
  "mountedGun",
  "tank",
  "sidecar",
  "gasMask",
  "periscope",
  "kills",
  "assists",
  "deaths",
  "captures",
  "woundMarks",
  "weaponDropped",
] as const;
type CardKey = (typeof cardKeys)[number];
export type SoldierCard = Pick<SoldierSnapshot, CardKey>;
export type WireSoldier = Omit<SoldierSnapshot, CardKey>;
// A soldier as sent: id and the hot fields that changed since the copy the
// page holds; "-": fields now gone; "=": 1, the soldier whole in place of that copy.
// Without earlier copies, every field.
export type WireSoldierChange = { id: number } & { [key: string]: unknown };
// The rest of a snapshot goes key by key, each only when it changed (flags,
// emplacements, fires, scores... mostly stand still); gone: keys now absent.
export type WireSnapshot = Partial<Omit<Snapshot, "players" | "weaponDrops">> &
  Pick<Snapshot, "tick"> & {
    gone?: string[];
    // Keys whose object or list changed only in part: what changed inside (Patch).
    patch?: Record<string, Patch>;
    // The soldiers sent: a soldier left out (count says how many there are) is held.
    players: WireSoldierChange[];
    count?: number;
    // Cards that changed since the last snapshot, by soldier id.
    cards?: [number, SoldierCard][];
    // list: weapons still moving; resting: ids of those lying still; settled:
    // the ones that came to rest (or changed) since the last snapshot.
    weaponDrops: { list: WireDrop[]; sequence: number; resting: number[]; settled?: WireDrop[] };
  };
export type Copies = { cards: [number, SoldierCard][]; drops: WireDrop[]; hot?: WireSoldier[]; rest?: Record<string, unknown> };
/** The last copy of each card or still weapon a room sent, as JSON. */
export class SentCopies {
  private readonly sent = new Map<number, string>();
  changed(id: number, value: unknown) {
    const json = JSON.stringify(value, compactNumber);
    if (this.sent.get(id) === json) return false;
    this.sent.set(id, json);
    return true;
  }
  keepOnly(ids: Set<number>) {
    for (const id of this.sent.keys()) if (!ids.has(id)) this.sent.delete(id);
  }
}
const compactValue = (value: unknown) =>
  typeof value === "number"
    ? compactNumber("", value)
    : value !== null && typeof value === "object"
      ? JSON.stringify(value, compactNumber)
      : value;
/**
 * The hot fields of each soldier a room last sent. A soldier's position,
 * look and motion change every tick; his timers, poses and actions seldom:
 * at 32 a side, sending only what changed is about half the snapshot.
 */
export class SentFields {
  private readonly sent = new Map<number, Map<string, unknown>>();
  change(hot: WireSoldier): WireSoldierChange {
    const fields = hot as unknown as Record<string, unknown>,
      id = hot.id;
    let last = this.sent.get(id);
    if (!last) this.sent.set(id, (last = new Map()));
    const out: WireSoldierChange = { id };
    for (const key in fields) {
      const value = fields[key];
      if (value === undefined || key === "id") continue;
      const compact = compactValue(value);
      if (last.get(key) !== compact) {
        out[key] = value;
        last.set(key, compact);
      }
    }
    const gone: string[] = [];
    for (const key of last.keys())
      if (fields[key] === undefined) {
        gone.push(key);
        last.delete(key);
      }
    if (gone.length) out["-"] = gone;
    return out;
  }
  keepOnly(ids: Set<number>) {
    for (const id of this.sent.keys()) if (!ids.has(id)) this.sent.delete(id);
  }
}
// A change to an object or list a client already holds. "$": -1 for an
// object, or the list's new length; "-": an object's keys now gone; every
// other key holds a new value or, where it is a Patch itself, a change inside.
// Snapshot values never use "$" as a key, so a plain object is always whole.
export type Patch = { $: number; "-"?: string[]; [key: string]: unknown };
const isObject = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object";
export const isPatch = (value: unknown): value is Patch => isObject(value) && !Array.isArray(value) && "$" in value;
/** What turns last into next, both as parsed from the wire; undefined when they match. */
export function patchOf(last: unknown, next: unknown): unknown {
  if (last === next) return undefined;
  if (!isObject(last) || !isObject(next) || Array.isArray(last) !== Array.isArray(next)) return next;
  let changed = false;
  if (Array.isArray(next)) {
    const before = last as unknown as unknown[],
      patch: Patch = { $: next.length };
    for (let i = 0; i < next.length; i++) {
      const inner = i < before.length ? patchOf(before[i], next[i]) : next[i];
      if (inner !== undefined) {
        patch[i] = inner;
        changed = true;
      }
    }
    return changed || before.length !== next.length ? patch : undefined;
  }
  const patch: Patch = { $: -1 },
    gone: string[] = [];
  for (const key in next) {
    const inner = key in last ? patchOf(last[key], next[key]) : next[key];
    if (inner !== undefined) {
      patch[key] = inner;
      changed = true;
    }
  }
  for (const key in last) if (!(key in next)) gone.push(key);
  if (gone.length) patch["-"] = gone;
  return changed || gone.length ? patch : undefined;
}
/** base with patch applied, sharing what it left alone; undefined when base is missing. */
export function applyPatch(base: unknown, patch: unknown): unknown {
  if (!isPatch(patch)) return patch;
  if (!isObject(base) || Array.isArray(base) !== patch.$ >= 0) return undefined;
  const out: Record<string, unknown> = Array.isArray(base) ? (base.slice(0, patch.$) as unknown as Record<string, unknown>) : { ...base };
  for (const key in patch) {
    if (key === "$" || key === "-") continue;
    const value = applyPatch(out[key], patch[key]);
    if (value === undefined) return undefined;
    out[key] = value;
  }
  for (const key of patch["-"] ?? []) delete out[key];
  if (Array.isArray(out) && out.length !== patch.$) return undefined;
  return out;
}
/**
 * Everything in a snapshot but its soldiers and fallen weapons, as last sent.
 * A key that changed goes whole, or as a Patch when that is shorter: a tank
 * moving changes a few of its numbers, and its guns, crew and orders stay put.
 */
export class SentTree {
  private readonly sent = new Map<string, { json: string; value: unknown }>();
  change(rest: Record<string, unknown>): { changed: Record<string, unknown>; patch: Record<string, Patch>; gone: string[] } {
    const changed: Record<string, unknown> = {},
      patch: Record<string, Patch> = {},
      gone: string[] = [];
    for (const key in rest) {
      const value = rest[key];
      if (value === undefined) continue;
      const json = JSON.stringify(value, compactNumber),
        last = this.sent.get(key);
      if (last?.json === json) continue;
      const parsed = isObject(value) ? (JSON.parse(json) as unknown) : value;
      this.sent.set(key, { json, value: parsed });
      const inner = last && isObject(parsed) ? patchOf(last.value, parsed) : undefined;
      if (isPatch(inner) && JSON.stringify(inner).length < json.length) patch[key] = inner;
      else changed[key] = value;
    }
    for (const key of this.sent.keys())
      if (rest[key] === undefined) {
        gone.push(key);
        this.sent.delete(key);
      }
    return { changed, patch, gone };
  }
}
function splitSoldier(pose: SoldierSnapshot): [WireSoldier, SoldierCard] {
  const hot: Record<string, unknown> = { ...pose },
    card: Record<string, unknown> = {};
  for (const key of cardKeys) {
    if (hot[key] !== undefined) card[key] = hot[key];
    delete hot[key];
  }
  return [hot as WireSoldier, card as SoldierCard];
}
/** Takes each snapshot's soldiers to send to each player apart (src/coop/soldier-relay.ts). */
export type Relay = { publish(poses: SoldierSnapshot[], hots: WireSoldier[], tick: number): void };
/**
 * A snapshot as sent. sent: what this room sent before; without it, everything
 * goes. With a relay, players is left empty, last, for each player's own.
 */
export function wireSnapshot(
  snapshot: Snapshot,
  sent?: { cards: SentCopies; drops: SentCopies; hot?: SentFields; rest?: SentTree; relay?: Relay },
): WireSnapshot {
  const { players: poses, weaponDrops, ...whole } = snapshot;
  let rest: Record<string, unknown> = whole,
    gone: string[] = [],
    patch: Record<string, Patch> = {};
  if (sent?.rest) {
    ({ changed: rest, patch, gone } = sent.rest.change(whole));
    rest.tick = whole.tick;
  }
  const cards: [number, SoldierCard][] = [];
  const hots = poses.map((pose) => {
    const [hot, card] = splitSoldier(pose);
    if (!sent || sent.cards.changed(pose.id, card)) cards.push([pose.id, card]);
    return hot;
  });
  sent?.relay?.publish(poses, hots, whole.tick);
  const players = sent?.relay ? [] : hots.map((hot) => (sent?.hot ? sent.hot.change(hot) : (hot as WireSoldierChange)));
  sent?.hot?.keepOnly(new Set(poses.map((pose) => pose.id)));
  const list: WireDrop[] = [],
    resting: number[] = [],
    settled: WireDrop[] = [];
  for (const drop of weaponDrops.list) {
    if (!drop.resting) {
      list.push(drop);
      continue;
    }
    resting.push(drop.id);
    if (!sent || sent.drops.changed(drop.id, drop)) settled.push(drop);
  }
  sent?.drops.keepOnly(new Set(resting));
  return {
    ...(rest as Pick<Snapshot, "tick">),
    ...(gone.length ? { gone } : {}),
    ...(Object.keys(patch).length ? { patch } : {}),
    count: poses.length,
    ...(cards.length ? { cards } : {}),
    weaponDrops: { list, sequence: weaponDrops.sequence, resting, ...(settled.length ? { settled } : {}) },
    players,
  };
}
/** A room's snapshot JSON (encodeState of a relay's wireSnapshot) with one player's soldiers put in. */
export function withSoldiers(stateJson: string, soldiers: string) {
  const end = '"players":[]}';
  if (!stateJson.endsWith(end)) throw Error("A relayed snapshot ends with its empty soldiers");
  return stateJson.slice(0, -2) + soldiers + "]}";
}
/** Every card and still weapon in a full snapshot, for a player who joins again. */
export function allCopies(snapshot: Snapshot): Copies {
  return {
    cards: snapshot.players.map((pose) => [pose.id, splitSoldier(pose)[1]]),
    drops: snapshot.weaponDrops.list.filter((drop) => drop.resting),
    hot: snapshot.players.map((pose) => splitSoldier(pose)[0]),
    rest: (({ players: _p, weaponDrops: _w, ...rest }) => rest)(snapshot),
  };
}
// A held soldier's copy moved on by seconds along its last velocity, as the
// server judges a round fired at him (heldPosition, src/lag-compensation.ts).
function carriedOn(pose: Record<string, unknown>, seconds: number): Record<string, unknown> {
  const at = heldPosition(pose as { x: number; z: number; vx?: number; vz?: number }, (pose.hp as number) > 0, seconds);
  return at === pose ? pose : { ...pose, x: at.x, z: at.z };
}
/** A client's copies: turns each snapshot as sent back into the whole snapshot. */
export class ReceivedCopies {
  private readonly cards = new Map<number, SoldierCard>();
  private readonly drops = new Map<number, WireDrop>();
  private readonly hot = new Map<number, Record<string, unknown>>();
  // The tick each soldier's copy was sent at, for carrying a held one on.
  private readonly hotTicks = new Map<number, number>();
  private tick = 0;
  private rest: Record<string, unknown> = {};
  clear() {
    this.cards.clear();
    this.drops.clear();
    this.hot.clear();
    this.hotTicks.clear();
    this.rest = {};
  }
  /** undefined when a copy is missing, so the client rejoins for all of them. */
  read(wire: WireSnapshot, copies?: Copies): Snapshot | undefined {
    if (copies) {
      this.clear();
      for (const [id, card] of copies.cards) this.cards.set(id, card);
      for (const drop of copies.drops) this.drops.set(drop.id, drop);
      for (const pose of copies.hot ?? []) this.hot.set(pose.id, { ...pose });
      const at = (copies.rest?.tick as number | undefined) ?? wire.tick;
      for (const id of this.hot.keys()) this.hotTicks.set(id, at);
      this.rest = { ...copies.rest };
    }
    const {
      players: hot,
      count,
      cards,
      gone,
      patch,
      weaponDrops: { list: moving, sequence, resting, settled },
      ...changed
    } = wire;
    // A first snapshot carries every key; after it, the last copy of each fills in.
    // Kept copies are cloned out: a screen may change what it is handed
    // (as it could each freshly parsed snapshot), never the copy itself.
    const rest = { ...this.rest, ...changed } as Record<string, unknown>;
    for (const key of gone ?? []) delete rest[key];
    for (const key in patch) {
      // A change to something never received: rejoin for every copy.
      const value = applyPatch(rest[key], patch[key]);
      if (value === undefined) return;
      rest[key] = value;
    }
    if (rest.phase === undefined) return;
    this.rest = rest;
    for (const [id, card] of cards ?? []) this.cards.set(id, card);
    for (const drop of settled ?? []) this.drops.set(drop.id, drop);
    const still = new Set(resting);
    for (const id of this.drops.keys()) if (!still.has(id)) this.drops.delete(id);
    if (this.drops.size !== still.size || hot.some((pose) => !this.cards.has(pose.id))) return;
    // Each soldier's hot fields: the last copy with this snapshot's changes.
    const changes = new Map(hot.map((change) => [change.id, change]));
    const tick = (rest.tick as number | undefined) ?? this.tick;
    const poses: Record<string, unknown>[] = [];
    // An older room's snapshot sends every soldier; a relayed one says how many there are.
    const ids = count === undefined ? hot.map((change) => change.id) : Array.from({ length: count }, (_, id) => id);
    for (const id of ids) {
      const change = changes.get(id);
      let pose = this.hot.get(id);
      if (!change) {
        // Held: far off, it comes less often (src/coop/soldier-relay.ts).
        // Carried on along its last velocity meanwhile, from the copy as sent.
        if (!pose || !this.cards.has(id)) return;
        poses.push(carriedOn(pose, (tick - (this.hotTicks.get(id) ?? tick)) / coopTickRate));
        continue;
      }
      // A soldier never seen whole: a copy went missing, so rejoin for all of them.
      if ((!pose || change["="]) && change.x === undefined) return;
      pose = pose && !change["="] ? { ...pose } : {};
      for (const key in change) if (key !== "-" && key !== "=") pose[key] = change[key];
      for (const key of (change["-"] as string[] | undefined) ?? []) delete pose[key];
      this.hot.set(id, pose);
      this.hotTicks.set(id, tick);
      poses.push(pose);
    }
    const kept = new Set(ids);
    for (const id of this.hot.keys())
      if (!kept.has(id)) {
        this.hot.delete(id);
        this.hotTicks.delete(id);
      }
    this.tick = tick;
    const list = [...moving, ...this.drops.values()].sort((a, b) => a.id - b.id);
    const players = poses.map(
      (pose) => ({ ...this.cards.get(pose.id as number)!, ...structuredClone(pose) }) as unknown as SoldierSnapshot,
    );
    return { ...structuredClone(rest), players, weaponDrops: { list, sequence } } as unknown as Snapshot;
  }
}

export type RoomMessage =
  | { type: "waiting"; seat: Seat; token: string; ack: number }
  // Something the squad should know that changes nothing else, such as a start that failed and can be tried again.
  | { type: "notice"; message: string }
  | {
      type: "state";
      round: number;
      state: WireSnapshot;
      local: LocalSoldierSnapshot;
      ack: number;
      events: Event[];
      // After a (re)join: every soldier's card and every weapon lying still.
      copies?: Copies;
      // This connection's count of state messages: a gap means a diff never
      // arrived, so the client rejoins for every copy (only a bug could cause one).
      n?: number;
      connected: Presence;
      pings: Pings;
      // To an idle player only: whole seconds until a bot takes their soldier.
      idle?: number;
      // After a (re)join: every destruction change of the round so far, in order.
      history?: DestructionChange[];
      // Once a second, to a player recording a profile: how the room kept up.
      server?: RoomStats;
      // A public battle's vote on removing a player, while one runs (src/coop/fair-play.ts).
      vote?: VoteView;
    }
  // seated: the seats with a player in the room, connected or not.
  // setup: where the next round fights, as the squad leader last chose it.
  // kits: each seat's kit (null where empty); listed: on the open squads board.
  | {
      type: "rematch";
      round: number;
      ready: Presence;
      connected: Presence;
      seated: Presence;
      kit: Loadout | null;
      setup: CoopSetup;
      kits: (Loadout | null)[];
      listed: boolean;
    }
  // To players mustering for the first round: who is in, their kits and readiness, the match and the listing.
  // away: a seat held for a player whose page is reloading.
  | { type: "squad"; seated: Presence; ready: Presence; kits: (Loadout | null)[]; setup: CoopSetup; listed: boolean; away?: Presence }
  // setup: the room fights there, on that side; the client opens that briefing instead.
  // removed: a vote of the battle's players removed this player; the Play
  // button keeps them out of this room for a while.
  | { type: "error"; message: string; setup?: CoopSetup; removed?: true };

// Positions, angles and timers to the millimetre or thousandth: about a fifth
// smaller on the wire, and far below anything a screen shows. Destruction
// changes travel as events, exactly, since clients replay them.
export const compactNumber = (_key: string, value: unknown) =>
  typeof value === "number" && !Number.isInteger(value) && Number.isFinite(value) ? Math.round(value * 1000) / 1000 : value;
export const encodeState = (state: WireSnapshot | Copies | Snapshot) => JSON.stringify(state, compactNumber);

// A shell's crater lists every ground cell it dug, as {"key":"-46,-201","depth":1.7496885576105425}:
// 93% of a round's destruction bytes (4.7 MB of history after 200 s of
// Spring Offensive). On the wire the cells go as runs along z, depths in
// micrometres: [x, z, count, depth, depth, ..., x, z, count, ...] in the
// original order. A key that isn't two whole numbers keeps the old form.
export type WireChange = DestructionChange & { cells?: number[] };
const micrometres = 1e6;
export function wireChange(change: DestructionChange): WireChange {
  if (!change.terrain.length) return change;
  const cells: number[] = [];
  let rowX = NaN,
    nextZ = NaN,
    countAt = -1;
  for (const { key, depth } of change.terrain) {
    const comma = key.indexOf(","),
      x = Number(key.slice(0, comma)),
      z = Number(key.slice(comma + 1));
    if (comma < 0 || !Number.isSafeInteger(x) || !Number.isSafeInteger(z) || !Number.isFinite(depth)) return change;
    if (x !== rowX || z !== nextZ) {
      rowX = x;
      cells.push(x, z, 0);
      countAt = cells.length - 1;
    }
    cells.push(Math.round(depth * micrometres));
    cells[countAt]++;
    nextZ = z + 1;
  }
  return { ...change, terrain: [], cells };
}
export function readChange(change: WireChange): DestructionChange {
  const { cells, ...rest } = change;
  if (!cells) return change;
  const terrain: DestructionChange["terrain"] = [];
  for (let i = 0; i < cells.length; ) {
    const x = cells[i++],
      z = cells[i++],
      count = cells[i++];
    for (let n = 0; n < count; n++) terrain.push({ key: `${x},${z + n}`, depth: cells[i++] / micrometres });
  }
  return { ...rest, terrain };
}
/** Events as the room sends them: destruction changes in their wire form. */
// Bots' attention and positioning notes are for solo playtests and tests; no
// screen draws them, so they stay on the server (about 3 KB a second).
const serverOnlyEvents = new Set<Event["type"]>(["botAttention", "botPosition"]);
export const wireEvents = (events: readonly Event[]) =>
  events.flatMap((e) => (serverOnlyEvents.has(e.type) ? [] : [e.type === "destruction" ? { ...e, change: wireChange(e.change) } : e]));

const booleanKeys = [
  "sprint",
  "aim",
  "fire",
  "reload",
  "mantle",
  "grenade",
  "smoke",
  "melee",
  "crouch",
  "prone",
  "firstPerson",
  "interact",
  "deployGun",
  "packGun",
  "redeploy",
  "whistle",
] as const;
function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function numberWithin(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
}
function roundNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}
// start: a player waiting in the lobby starts the round now, alone if need be;
// others can still drop in while it runs.
function readSetup(value: unknown): CoopSetup | undefined {
  const setup = record(value) ? value : { map: defaultCoopMapId };
  if (!isCoopMap(setup.map)) return;
  // A public battle's setup is the room's own: only its battlefield and first side vary.
  if (setup.public === true) return battleSetup(setup.map, setup.side === "red" ? "red" : "blue");
  return coopSetup(
    setup.map,
    setup.tanks === true,
    setup.rain === true,
    setup.side === "red" ? "red" : "blue",
    readDifficulty(setup.difficulty),
    readCoopMode(setup.mode),
    setup.versus === true,
  );
}
export function readClientMessage(
  data: unknown,
):
  | Join
  | RoundInput
  | Rematch
  | NextBattle
  | MusterReady
  | SquadListed
  | ReportPlayer
  | CastVote
  | { type: "leave" }
  | { type: "start" }
  | undefined {
  if (typeof data !== "string" || data.length > 2048) return;
  let value: unknown;
  try {
    value = JSON.parse(data);
  } catch {
    return;
  }
  if (!record(value)) return;
  if (value.type === "leave") return { type: "leave" };
  if (value.type === "start") return { type: "start" };
  if (
    value.type === "rematch" &&
    roundNumber(value.round) &&
    (value.kit === null || (typeof value.kit === "string" && loadoutIds.includes(value.kit as Loadout)))
  ) {
    return { type: "rematch", round: value.round, kit: value.kit as Loadout | null };
  }
  if (value.type === "ready" && (value.kit === null || (typeof value.kit === "string" && loadoutIds.includes(value.kit as Loadout))))
    return { type: "ready", kit: value.kit as Loadout | null };
  if (value.type === "listed" && typeof value.listed === "boolean") return { type: "listed", listed: value.listed };
  if (value.type === "report" && isSeat(value.seat) && isReportReason(value.reason))
    return { type: "report", seat: value.seat, reason: value.reason };
  if (value.type === "vote" && typeof value.yes === "boolean") return { type: "vote", yes: value.yes };
  if (value.type === "next" && (value.round === 0 || roundNumber(value.round)) && record(value.setup)) {
    const setup = readSetup(value.setup);
    return setup && { type: "next", round: value.round, setup };
  }
  if (
    value.type === "join" &&
    typeof value.version === "number" &&
    typeof value.mapRevision === "string" &&
    typeof value.kit === "string" &&
    loadoutIds.includes(value.kit as Loadout)
  ) {
    if (value.resume !== undefined && (typeof value.resume !== "string" || !/^[0-9a-f-]{36}$/.test(value.resume))) return;
    // A client from before maps were offered fights at Fort Vaux.
    const setup = readSetup(value.setup);
    if (!setup) return;
    return {
      type: "join",
      version: value.version,
      mapRevision: value.mapRevision,
      kit: value.kit as Loadout,
      resume: value.resume,
      setup,
      ...(value.listed === true ? { listed: true as const } : {}),
      ...(value.playing === true && value.resume !== undefined ? { playing: true as const } : {}),
    };
  }
  if (value.type !== "input" || !roundNumber(value.round) || !roundNumber(value.sequence) || !record(value.command)) return;
  const source = value.command;
  if (
    !numberWithin(source.x, -1.5, 1.5) ||
    !numberWithin(source.z, -1.5, 1.5) ||
    !numberWithin(source.yaw, -Math.PI, Math.PI) ||
    !numberWithin(source.pitch, -1.1, 1.1)
  )
    return;
  const command: Command = { ...idle(), x: source.x, z: source.z, yaw: source.yaw, pitch: source.pitch };
  for (const key of booleanKeys) {
    if (source[key] !== undefined && typeof source[key] !== "boolean") return;
    if (typeof source[key] === "boolean") command[key] = source[key];
  }
  if (source.equip === "primary" || source.equip === "sidearm") command.equip = source.equip;
  if (typeof source.loadout === "string" && loadoutIds.includes(source.loadout as Loadout)) command.loadout = source.loadout as Loadout;
  // Fire missions, flares and gas shells called on the tactical map.
  for (const key of ["artillery", "flare", "gasStrike"] as const) {
    const target = source[key];
    if (target === undefined) continue;
    if (
      !record(target) ||
      !numberWithin(target.x, -2000, 2000) ||
      !numberWithin(target.z, -2000, 2000) ||
      (target.area !== undefined && typeof target.area !== "boolean") ||
      (target.ranging !== undefined && typeof target.ranging !== "boolean") ||
      (target.shell !== undefined && !shellKinds.includes(target.shell as ShellKind))
    )
      return;
    command[key] = {
      x: target.x,
      z: target.z,
      ...(target.area ? { area: true } : {}),
      ...(key === "artillery" && target.ranging ? { ranging: true } : {}),
      ...(key === "artillery" && target.shell ? { shell: target.shell as ShellKind } : {}),
    };
  }
  if (source.shell === "ap" || source.shell === "he") command.shell = source.shell;
  if (source.deploy !== undefined) {
    if (typeof source.deploy !== "string" || !/^(mate:\d{1,2}|[A-Za-z0-9]{1,3})?$/.test(source.deploy)) return;
    command.deploy = source.deploy;
  }
  if (source.gasMask !== undefined) {
    if (typeof source.gasMask !== "boolean") return;
    command.gasMask = source.gasMask;
  }
  // A tank's driving keys, or a mortar's range wheel.
  if (source.drive !== undefined) {
    const drive = source.drive;
    if (!record(drive) || !numberWithin(drive.throttle, -1, 1) || !numberWithin(drive.turn, -1, 1)) return;
    command.drive = { throttle: drive.throttle, turn: drive.turn };
    if (drive.toward !== undefined) {
      if (typeof drive.toward !== "number" || !Number.isFinite(drive.toward)) return;
      command.drive.toward = drive.toward;
    }
  }
  const input: RoundInput = { type: "input", round: value.round, sequence: value.sequence, command };
  if (value.salute === true) input.salute = true;
  if (value.rally === true) input.rally = true;
  if (value.spot === true) input.spot = true;
  // A malformed report is ignored rather than ejecting the player.
  if (Number.isSafeInteger(value.ping) && numberWithin(value.ping, 0, maxReportedPing)) input.ping = value.ping as number;
  if (numberWithin(value.view, 0, 1e9)) input.view = value.view;
  if (value.profile === true) input.profile = true;
  return input;
}
