import { holdOffered } from "../hold-offered";
import { holdSides } from "../hold-sides";
import { mapCards, type OfferedCard, type OfferedMapId } from "../maps/cards";
import { workKinds, type WorkKind } from "../hold-works";
import { isNameSeed } from "../name-seed";
import { readVeterans } from "../section-veterans";
import {
  applyPatch,
  cloneJson,
  compactJson,
  shaped,
  SentFields as NetSentFields,
  type Patch,
  type SentCopies,
  type SentTree,
} from "../net/delta";
export { applyPatch, compactNumber, isPatch, patchOf, SentCopies, SentObject, SentTree, type Patch } from "../net/delta";
import { shellKinds, type ShellKind } from "../shell-kinds";
import { arrivingPosition, heldPosition } from "../lag-compensation";
import type { DestructionChange } from "../destruction";
import type { Emplacement } from "../emplacements";
import { loadoutIds, type Loadout } from "../loadouts";
import type { MapDefinition } from "../map";
import type { Game } from "../simulation";
import { resolveTeamSize } from "../combat-rules";
import { difficulties, type Event, type Difficulty, type Team } from "../sim-types";
import { idle, type Command } from "../command";
import type { V3, Vec } from "../engine/vec";
import { type StepTicks, ticksPerSecond } from "../engine/tick";
import { mapTraits } from "../map-traits";
import { supportsTanks } from "../tanks";
import { supportsRain } from "../weather";
import { dropShape, type DroppedWeapon } from "../weapon-drops";
import type { LocalSoldierSnapshot, SoldierSnapshot } from "./soldier-snapshot";
import type { SpotMark } from "../spotting";
import type { RoundHonours } from "../round-honours";
import { isReportReason, type ReportReason, type VoteView } from "./fair-play";

// What each number changed. Those before 45 are in this file's history.
// 45: valour (src/valour.ts): Command.valour, Soldier.valour in the local
// snapshot, the snapshot's strafes, and the valour and strafe events.
// 46: a player's section (src/section.ts): Command.order, the snapshot's
// sections and the section event.
// 47: the iron trooper (src/iron-trooper.ts): Soldier.plate, the "iron" valour
// order and the iron event.
// 48: kicks (src/kick.ts: Command.kick, Soldier.kick and shove, the kick event)
// and the "takedown" melee.
// 49: men who carry over between battles (src/section-veterans.ts):
// Command.veterans, Soldier.name, SectionMan.battles and Section.reserve.
// 50: Hold the Line (src/hold-line.ts): the "hold" mode, Snapshot.hold,
// Soldier.away and sides of different sizes.
// 51: what players build in it (src/hold-works.ts): Command.build and
// callWave, HoldState's stores and works, DestructionChange.laid and "work" events.
// 52: co-op missions (src/missions/): the "mission" mode, Snapshot.mission,
// Soldier.chute and "mission" events.
// 53: 60 Hz (src/engine/tick.ts StepTicks): a room says how far it steps
// (Snapshot.stepTicks), a page sends an input per step, and the snapshots
// between whole ticks carry only what moved (wireHalfTick). A page's own
// soldier, fallen weapons, presence and pings go only when they change, and
// craters in millimetres.
// 54: Eye in the Sky (src/missions/eye-in-the-sky.ts): MissionState.planes and
// partner, and Soldier.aloft.
// 55: the Ypres mine (src/mine.ts): Snapshot.mine, the mine event, and "mine"
// destruction changes, whose ground each page works out from DestructionChange.mine.
// 56: Dawn Patrol (src/missions/dawn-patrol.ts): the flanders-sky field,
// MissionState.air, the shapes of its planes, and "burst" and "air" events.
// 57: Soldier.scavenged.
// 58: the big maps' set pieces: solid siege guns at Verdun and the Spring
// Offensive, Ypres' reared tank and church gable, and the shell hole behind the tank.
// 59: OffensiveState.lanes, Soldier.deployAt "lane:<n>" and the "retaken" event.
// 60: the Spring Offensive's covered ways and posts, ground both ends walk on.
// 61: Verdun's attack in four phases, and Fort Souville's gate and ditch, solid, on the field.
// 62: Verdun's French posts, its second ravine and the living wood.
// 63: Nimy's lanes and its two moored barges. 64: its new terraces and the side street between them.
// 65: Railhead's rolling wagons, trolley and footbridge (src/rolling-stock.ts):
// a page walks its own rider along with them, and "shunt" changes.
// 66: the flooded Hanebeek at Ypres: MapDefinition.flood, its bed, and the pace of wading it.
// 68: Verdun's German capture-the-flag drop, in the support trench: a page works out the drops for itself.
// 69: Ypres' closed pillboxes, solid, and a phase's counterattack (OffensiveState.counterattack).
// 71: Ypres' pillboxes take four direct hits a part, on footings 1.6 m deep: both ends work out what a shell does.
// 72: Gallipoli's attack in five phases.
// 75: the artillery revamp: calls reach 150 m on the map, shells fall inside a
// FireMission's `radius`, and shrapnel, ranging rounds and fire plans are gone.
// 76: Sawmill Valley's timber slides (Soldier.slide, src/timber-slides.ts), its
// motorcycles beside the cars, and the covered way out of each base.
// 77: Gallipoli's terraces, narrower Nek and cliff path, ground both ends walk on.
// 78: the Zeppelin's slung cars and catwalk, her loose chests, and the voyage a
// page reads from the tick (src/airship-voyage.ts).
// 79: Command.planning, so that a side's bots leave the guns to a player with the map open.
// 80: Verdun's attack has more men and time, and France comes back slower.
// 81: St Eloi's craters: each side's own reports of the flags (Snapshot.reports), so many flares each.
// 82: Nimy's barge moved clear of the swing span, tougher crossings, and pieces
// that stand on a single support no longer falling to the first blast anywhere.
// 83: Fort Vaux on three levels: its lamps that go out (Snapshot.lampsOut), sandbag
// walls (Snapshot.barricades, Soldier.bagging) and attack and defend.
// 84: Mons is a city: every house, street, flag and spawn of the map has moved.
// 85: a player's own name: Command.nameSeed, and Soldier.name on a person.
// 86: an attack in waves whistles its men over: the event "wave" (src/ai/wave.ts).
// 87: a player's whistle forms men up on him first (ChargeState.musters, the event "muster").
// 88: everyone comes back after 5 s; bots aim at the chest; new spawns on every attack, and new
// ground and flag order on Ypres and Gallipoli (OffensivePlan.phases).
// 89: a big push is marked in the event "wave" (src/ai/wave.ts).
// 90: the cavalry charge at Beersheba (src/missions/charge.ts): Soldier.horse, .thrown and
// the ride in MissionState, and its field.
// 91: Gallipoli's defenders take a line at their flag (OffensivePlan.stand).
// 92: Lights Out crosses all of no man's land: its start, the wire of Ypres at night, and the
// mission events "stir" and "calm".
// 93: the Dawn Patrol's squadron (src/missions/dawn/squadron.ts): Plane.side "friends", .prey and .onTail,
// AirState.rails, .drift, .winches and .mark, and more "air" and "burst" events.
// 94: with one lane left the defence comes back along its whole line (lanesInUse), and
// Germany's men and time on Mons.
// 95: its big dogfight: the stage "melee" and its "air" events.
// 96: its running train: AirState.line, and "air" events for its guns and its escape.
// 97: Lights Out's dugout, generator and searchlight: the ground, MissionState.asleep and .lanterns.
// 98: Burn the Airship's fire and jump (src/missions/airship-fire.ts): her walkway that falls
// in, its numbers in MissionState.tally, and the cord a falling man pulls.
// 99: the Dawn Patrol's engine fire and the glide home: AirState.fire, .engine, .landed and .sky, balloons by their place, and "air" events.
// 100: Lights Out's raiders: Soldier.slung, a body in Soldier.tending, a "tin" thrown, and shells on the run home.
// 101: Burn the Airship's jobs (src/missions/airship-jobs.ts): the engine car that falls off, the bombs, the
// wheel, their numbers in MissionState.tally and MissionGoal.wait.
// 102: the ride in to the airship (src/missions/airship-ride.ts): its clock and who has jumped, in MissionState.tally.
// 103: Gallipoli's defenders take a full line, and waves go in under their own shells (src/ai/wave.ts).
// 104: ways up out of the German support trench at Ypres, and its Germans hold a line (src/trench-map.ts).
// 105: cover is built down to the ground under it (src/seat-cover.ts), so its boxes are taller.
// 106: a horse kills whoever he touches ("trod", src/missions/charge.ts).
// 108: Changing Orders (src/orders.ts): the "orders" mode, Snapshot.orders and "orders" events.
// 109: scenes as a line falls (src/phase-scenes.ts): OffensiveState.scene, nobody hurt while one
// plays, and "landmark" changes that lay new cover (DestructionChange.shapes).
// 110: a horse climbs out of a trench he is ridden along (wayOut, src/cavalry/horse.ts), and the riders who come through stay (src/cavalry/course.ts).
// 111: a man wedged against a solid may step away from it (moveAcrossSupports, src/map.ts), and Lights Out's guards see less.
// 112: Burn the Airship differs from run to run (src/missions/airship-deal.ts): which engine car goes, two of four
// lesser jobs, and the pieces of her that a client and the room must both have.
// 113: Eye in the Sky rebuilt (src/missions/eye/): MissionState.eye and .fog, Plane.nod and .lean for its aeroplane, the
// enemy's tank and the patrol car on the Spring Offensive's mission field, and "eye" and "marked" events.
// 115: one great moment on each big map (src/moments.ts): Snapshot.moment and "moment" events, the ground it opens
// by a patch's name, Ypres's mine fired by hand, and new boxes at Mons, Verdun and Gallipoli.
// 116: a mark names who pointed, and can be a tank, a flag or a fallen friend (SpotMark, src/spotting.ts).
// 117: Lights Out's shell store and gong (src/missions/raid-store.ts): bays dug in the map, "fuse" and "heard"
// mission events, MissionGoal.near and a mine that players light.
// 118: the quiet after a flag falls (src/lull.ts): OffensiveState.lull, wounds dressed below 90 while it lasts, and 3 s unhurt after coming back.
export const coopProtocol = 118;
// The clock's ticks a second: every time on the wire counts these.
export const coopTickRate = ticksPerSecond;
// How far a room steps, unless its host says otherwise: half a tick, 60 steps
// a second, with a snapshot after each.
export const coopStepTicks: StepTicks = 0.5;
// A dropped player's seat is theirs this long (Cody, 2026-12-27).
export const reconnectMs = 60_000;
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
export type CoopMapId = Exclude<OfferedMapId, "training">;
const coopCards = mapCards.filter((card): card is OfferedCard & { id: CoopMapId } => !card.traits.practice);
export const coopMapNames = Object.fromEntries(coopCards.map((card) => [card.id, card.name])) as Record<CoopMapId, string>;
export const coopMapIds: readonly CoopMapId[] = coopCards.map((card) => card.id);
export const defaultCoopMapId: CoopMapId = "fort-vaux";
export const isCoopMap = (id: unknown): id is CoopMapId => coopMapIds.includes(id as CoopMapId);
// The Worker runs the whole battle for every player, and every soldier goes
// to every screen. Full snapshots 30 times a second at 32 a side sent ~550
// KB/s to each player and one link backed up to 500 KB (2026-12-13); with
// only changed fields on the wire (protocol 24) a 16-a-side Spring room ran
// ~200-260 KB/s with nothing queued, and a backed-up socket now skips stale
// snapshots, so co-op fronts fight 32 a side again.
export const coopMaxTeamSize = 32;
/** A mission sets its own two sides, which come to no more men in all than two full teams. */
export const coopTeamSize = (map: MapDefinition) => (map.mission ? map.mission.crew : Math.min(coopMaxTeamSize, resolveTeamSize(map)));
// What the first player in a room chose on the briefing; the room plays it.
// side: the army both players fight for (the map's first army is blue).
// difficulty: how well every bot in the room fights, both armies alike. A
// client from before it was offered sends none and gets Regular.
// mode: "map" plays the battlefield's own mode (attack and defend where it
// plans one), "domination" plain domination, "orders" Changing Orders where it is laid out, "ctf" capture the flag where the
// map lays it out, "hold" Hold the Line where it plans an attack; the Worker settles a mode the map can't play to "map".
export const coopModes = ["map", "domination", "orders", "ctf", "hold", "mission"] as const;
export type CoopMode = (typeof coopModes)[number];
// A mode players can't pick now (src/hold-offered.ts) reads as the battlefield's own, on the pages and the Worker alike.
export const readCoopMode = (value: unknown): CoopMode =>
  coopModes.includes(value as CoopMode) && (value !== "hold" || holdOffered) ? (value as CoopMode) : "map";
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
  // Always together and on one side, whatever was asked for: the side that
  // holds in Hold the Line, and the side the map calls blue in a mission.
  // A battlefield that plays only one mode says so itself, as its page does
  // (src/app/page-map.ts): asked for its own mode at Sawmill Valley, the room
  // said "map" and the page "ctf", and the page reloaded to follow it for ever.
  const { missionOnly, ctfOnly } = mapTraits({ id: map });
  mode = missionOnly ? "mission" : ctfOnly ? "ctf" : readCoopMode(mode);
  const only = mode === "mission" ? "blue" : mode === "hold" ? holdSides[map] : undefined;
  return {
    map,
    tanks: tanks && supportsTanks({ id: map }),
    rain: rain && supportsRain({ id: map }),
    side: only ?? side,
    difficulty: readDifficulty(difficulty),
    mode,
    ...(versus && !only ? { versus: true as const } : {}),
  };
}
/** A public battle on this battlefield: both sides split between strangers, bots in every empty seat. */
export const battleSetup = (map: CoopMapId, side: Team = "blue"): CoopSetup => ({
  ...coopSetup(map, true, true, side, "regular", "map", true),
  public: true,
});
// The battlefields a public battle moves through, one after another. The two
// six-a-side interiors seat too few strangers to be worth the wait.
export const battleRotation: readonly CoopMapId[] = coopCards
  .filter((card) => card.publicTurn)
  .sort((a, b) => a.publicTurn! - b.publicTurn!)
  .map((card) => card.id);
/** Where a public battle fights after this one. */
export function nextBattle(last: Pick<CoopSetup, "map" | "side">): CoopSetup {
  const at = battleRotation.indexOf(last.map);
  return battleSetup(battleRotation[(at + 1) % battleRotation.length], last.side);
}
/** How many players a room seats: a squad's four, or a public battle's, at most every soldier on the field. */
export const roomSeats = (setup: Pick<CoopSetup, "public"> & { map?: CoopMapId }, teamSize: number) =>
  setup.public
    ? Math.min(coopBattleSeats, 2 * teamSize)
    : // A two-seater takes two.
      setup.map && mapTraits({ id: setup.map }).flight
      ? 2
      : coopSquadSeats;
/** The places a squad has on a battlefield: four, or two in a two-seater. */
export const squadPlaces = (map: CoopMapId): readonly number[] => squadSeats.slice(0, roomSeats({ map }, coopMaxTeamSize));
/** Whether everyone in a squad has a place on that battlefield. */
export const squadFits = (map: CoopMapId, seated: Presence) => !seated.some((here, seat) => here && !squadPlaces(map).includes(seat));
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
// spot: the Spot key, pressed this tick (src/spotting.ts); point: where on the open map, if it was.
// watch: while dead, the soldier the sender is watching (src/spectate.ts).
export type Input = {
  type: "input";
  sequence: number;
  command: Command;
  salute?: true;
  rally?: true;
  spot?: true;
  point?: Vec;
  watch?: number;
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
  | "stepTicks"
  | "duration"
  | "phase"
  | "winner"
  | "sectors"
  | "reports"
  | "lampsOut"
  | "barricades"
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
  | "strafes"
  | "mine"
  | "moment"
  | "sections"
  | "fires"
  | "offensive"
  | "hold"
  | "orders"
  | "mission"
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
  artillery: Pick<Game["artillery"], "readyAt" | "missions" | "shells" | "reports" | "boundary">;
  // The newest destruction revision; changes arrive as destruction events.
  world: number;
  players: SoldierSnapshot[];
  // The seats with a player in them now, in seat order; the rest are bots.
  humans: readonly number[];
  // Per seat.
  salutes: readonly number[];
  rallies: readonly (RallyPoint | null)[];
  // On a page, between whole ticks: the soldiers this snapshot says nothing
  // new of. Only where they stand has changed, carried on by half a tick.
  held?: ReadonlySet<number>;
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
  // Steps run, and how many a second are due (60 at half a tick a step).
  ticks: number;
  dueTicks: number;
  publishes: number;
  // Ticks owed after the timer ran (0 when on time) and the most run in one go.
  behindMax: number;
  burstMax: number;
  // Longest wait between timer callbacks; they're due every step (17 ms at 60 Hz).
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
  "scavenged",
  "kills",
  "assists",
  "deaths",
  "captures",
  "woundMarks",
  "weaponDropped",
] as const;
const blankCard = shaped(cardKeys);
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
    // Fallen weapons still moving, and the ids of those lying still.
    drops?: WireDrops;
    // The weapons that came to rest (or changed) since the last snapshot.
    settled?: WireDrop[];
    // Sent between whole ticks: only what moved on the half tick.
    half?: true;
  };
type WireDrops = { list: WireDrop[]; sequence: number; resting: number[] };
/** What a half tick moves besides soldiers. */
export type HalfTickState = Pick<Snapshot, "tick" | "world" | "projectiles" | "grenades">;
export type Copies = { cards: [number, SoldierCard][]; drops: WireDrop[]; hot?: WireSoldier[]; rest?: Record<string, unknown> };
/** The hot fields of each soldier a room last sent (src/net/delta.ts). */
export class SentFields extends NetSentFields<WireSoldier> {}
function splitSoldier(pose: SoldierSnapshot): [WireSoldier, SoldierCard] {
  const card: Record<string, unknown> = { ...blankCard };
  for (const key of cardKeys) card[key] = pose[key];
  // The card's keys stay behind on the soldier, undefined, which nothing sends.
  const hot: Record<string, unknown> = { ...pose, ...blankCard };
  return [hot as WireSoldier, card as SoldierCard];
}
/** Takes each snapshot's soldiers to send to each player apart (src/coop/soldier-relay.ts). */
export type Relay = {
  publish(poses: SoldierSnapshot[], hots: WireSoldier[], tick: number): void;
  publishHalf(poses: SoldierSnapshot[], hots: WireSoldier[], tick: number): void;
};
/**
 * A snapshot as sent. sent: what this room sent before; without it, everything
 * goes. With a relay, players is left empty, last, for each player's own.
 */
const wireDrops = ({ list, sequence }: Snapshot["weaponDrops"]): WireDrops => ({
  list: list.filter((drop) => !drop.resting),
  sequence,
  resting: list.filter((drop) => drop.resting).map((drop) => drop.id),
});
export function wireSnapshot(
  snapshot: Snapshot,
  sent?: { cards: SentCopies; drops: SentCopies; hot?: SentFields; rest?: SentTree; relay?: Relay },
): WireSnapshot {
  const { players: poses, weaponDrops, ...others } = snapshot;
  const whole = { ...others, drops: wireDrops(weaponDrops) };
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
  const settled = weaponDrops.list.filter((drop) => drop.resting && (!sent || sent.drops.changed(drop.id, drop)));
  sent?.drops.keepOnly(new Set(whole.drops.resting));
  return {
    ...(rest as Pick<Snapshot, "tick">),
    ...(gone.length ? { gone } : {}),
    ...(Object.keys(patch).length ? { patch } : {}),
    count: poses.length,
    ...(cards.length ? { cards } : {}),
    ...(settled.length ? { settled } : {}),
    players,
  };
}
/**
 * The snapshot of a half tick as sent: rounds, grenades and the soldiers who
 * moved on it (poses). The page holds everything else, and carries what was
 * moving on for the half tick (ReceivedCopies.read, applyCoopSnapshot).
 */
export function wireHalfTick(
  state: HalfTickState,
  poses: SoldierSnapshot[],
  count: number,
  sent: { cards: SentCopies; rest: SentTree; relay: Relay },
): WireSnapshot {
  const { changed, patch } = sent.rest.change(state, true),
    cards: [number, SoldierCard][] = [];
  const hots = poses.map((pose) => {
    const [hot, card] = splitSoldier(pose);
    if (sent.cards.changed(pose.id, card)) cards.push([pose.id, card]);
    return hot;
  });
  sent.relay.publishHalf(poses, hots, state.tick);
  return {
    ...changed,
    tick: state.tick,
    half: true,
    ...(Object.keys(patch).length ? { patch } : {}),
    count,
    ...(cards.length ? { cards } : {}),
    players: [],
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
    rest: (({ players: _p, weaponDrops, ...rest }) => ({ ...rest, drops: wireDrops(weaponDrops) }))(snapshot),
  };
}
type HeldPose = { x: number; y: number; z: number; yaw: number; vx?: number; vz?: number; hp: number };
// Steeper or quicker than this in a tick, a climb or turn isn't carried on.
const carriedClimb = 0.3,
  carriedTurn = 0.3;
/**
 * A held soldier's copy moved on by `ticks` along its last velocity, as the
 * server judges a round fired at him (heldPosition, src/lag-compensation.ts).
 * before: his copy a tick earlier, for a hold of half a tick only (between
 * two whole ticks): the slope he is on and his turn go on by half, too.
 */
function carriedOn(copy: Record<string, unknown>, ticks: number, before?: HeldPose): Record<string, unknown> {
  const pose = copy as HeldPose,
    alive = pose.hp > 0,
    at = heldPosition(pose, alive, ticks / coopTickRate);
  if (!before || !alive) return at === pose ? copy : { ...copy, x: at.x, z: at.z };
  const climb = pose.y - before.y,
    turn = Math.atan2(Math.sin(pose.yaw - before.yaw), Math.cos(pose.yaw - before.yaw));
  return {
    ...copy,
    x: at.x,
    z: at.z,
    y: pose.y + (Math.abs(climb) < carriedClimb ? climb * ticks : 0),
    yaw: pose.yaw + (Math.abs(turn) < carriedTurn ? turn * ticks : 0),
  };
}
const pick = (from: Record<string, unknown>, keys: readonly string[]) => Object.fromEntries(keys.map((key) => [key, from[key]]));
/** A client's copies: turns each snapshot as sent back into the whole snapshot. */
export class ReceivedCopies {
  private readonly cards = new Map<number, SoldierCard>();
  private readonly drops = new Map<number, WireDrop>();
  private readonly hot = new Map<number, Record<string, unknown>>();
  // The tick each soldier's copy was sent at, for carrying a held one on.
  private readonly hotTicks = new Map<number, number>();
  // Each soldier's copy before that one, and its tick.
  private readonly before = new Map<number, { pose: HeldPose; tick: number }>();
  private tick = 0;
  private rest: Record<string, unknown> = {};
  // The last snapshot handed out.
  private out?: Snapshot;
  clear() {
    this.cards.clear();
    this.drops.clear();
    this.hot.clear();
    this.hotTicks.clear();
    this.before.clear();
    this.rest = {};
    this.out = undefined;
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
    const { players: hot, count, cards, gone, patch, settled, half, ...changed } = wire;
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
    const drops = rest.drops as WireDrops;
    if (!half) {
      const still = new Set(drops.resting);
      for (const id of this.drops.keys()) if (!still.has(id)) this.drops.delete(id);
      if (this.drops.size !== still.size) return;
    }
    if (hot.some((pose) => !this.cards.has(pose.id))) return;
    // Each soldier's hot fields: the last copy with this snapshot's changes.
    const changes = new Map(hot.map((change) => [change.id, change]));
    const tick = (rest.tick as number | undefined) ?? this.tick;
    // The snapshot this one adds to, when it was sent between whole ticks.
    const last = half ? this.out : undefined,
      carded = new Set((cards ?? []).map(([id]) => id)),
      heldOn = new Set<number>();
    const players: SoldierSnapshot[] = [];
    // Copies are cloned out: a screen may change what it is handed.
    const show = (id: number, pose: Record<string, unknown>) =>
      players.push({ ...this.cards.get(id)!, ...cloneJson(pose) } as unknown as SoldierSnapshot);
    // An older room's snapshot sends every soldier; a relayed one says how many there are.
    const ids = count === undefined ? hot.map((change) => change.id) : Array.from({ length: count }, (_, id) => id);
    for (const id of ids) {
      const change = changes.get(id);
      let pose = this.hot.get(id);
      if (!change) {
        // Held: far off, it comes less often (src/coop/soldier-relay.ts).
        // Carried on along its last velocity meanwhile, from the copy as sent.
        if (!pose || !this.cards.has(id)) return;
        const at = this.hotTicks.get(id) ?? tick,
          before = tick - at === 0.5 ? this.before.get(id) : undefined;
        const on = carriedOn(pose, tick - at, before?.tick === at - 1 ? before.pose : undefined),
          shown = last?.players[id];
        if (shown && !carded.has(id)) {
          const { x, y, z, yaw } = on as HeldPose;
          heldOn.add(id);
          players.push({ ...shown, x, y, z, yaw });
        } else show(id, on);
        continue;
      }
      // A soldier never seen whole: a copy went missing, so rejoin for all of them.
      if ((!pose || change["="]) && change.x === undefined) return;
      const at = this.hotTicks.get(id) ?? tick;
      if (pose) this.before.set(id, { pose: pose as HeldPose, tick: at });
      const held = pose && rest.stepTicks === 0.5 && tick - at > 1 ? (pose as HeldPose) : undefined;
      const { "=": whole, "-": over, ...fields } = change;
      pose = pose && !whole ? Object.assign({ ...pose }, fields) : fields;
      // Undefined, not deleted: a deletion makes a hash table of the object.
      for (const key of (over as string[] | undefined) ?? []) pose[key] = undefined;
      this.hot.set(id, pose);
      this.hotTicks.set(id, tick);
      const now = pose as HeldPose;
      if (held && held.hp > 0 && now.hp > 0) {
        const { x, z } = arrivingPosition(now, held, (tick - at) / coopTickRate);
        show(id, { ...pose, x, z });
      } else show(id, pose);
    }
    const kept = new Set(ids);
    for (const id of this.hot.keys())
      if (!kept.has(id)) {
        this.hot.delete(id);
        this.hotTicks.delete(id);
      }
    this.tick = tick;
    // Between whole ticks the drops, and every key that wasn't sent, are the ones last handed out.
    const shared = last ? pick(rest, [...Object.keys(changed), ...Object.keys(patch ?? {})]) : rest;
    const list = last?.weaponDrops ?? {
      list: [...cloneJson(drops.list), ...this.drops.values()].sort((a, b) => a.id - b.id),
      sequence: drops.sequence,
    };
    const { drops: _drops, ...fresh } = shared;
    return (this.out = {
      ...last,
      ...cloneJson(fresh),
      players,
      weaponDrops: list,
      held: half ? heldOn : undefined,
    } as unknown as Snapshot);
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
      // The page's own soldier: whole, or a Patch of what changed since the last message.
      local: LocalSoldierSnapshot | Patch;
      ack: number;
      events: Event[];
      // After a (re)join: every soldier's card and every weapon lying still.
      copies?: Copies;
      // This connection's count of state messages: a gap means a diff never
      // arrived, so the client rejoins for every copy (only a bug could cause one).
      n?: number;
      // Only when they changed since the last message to this page.
      connected?: Presence;
      pings?: Pings;
      // To an idle player only: whole seconds until a bot takes their soldier.
      idle?: number;
      // After a (re)join: every destruction change of the round so far, in order.
      history?: DestructionChange[];
      // Once a second, to a player recording a profile: how the room kept up.
      server?: RoomStats;
      // A public battle's vote on removing a player, while one runs (src/coop/fair-play.ts).
      vote?: VoteView;
      // Once the round is over: its honours.
      honours?: RoundHonours;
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
export const encodeState = (state: WireSnapshot | Copies | Snapshot) => compactJson(state);

// A shell's crater lists every ground cell it dug, as {"key":"-46,-201","depth":1.7496885576105425}:
// 93% of a round's destruction bytes (4.7 MB of history after 200 s of
// Spring Offensive). On the wire the cells go as runs along z:
// [x, z, count, depth, step, step, ..., x, z, count, ...] in the original
// order, the first depth in millimetres and each later one as its difference
// from the last. Ground slopes gently, so the differences are short, repeat
// often and pack well: every player's copy of a shell's crater is packed
// apart, and those were the slowest ticks a room had. A key that isn't two
// whole numbers keeps the old form.
export type WireChange = DestructionChange & { cells?: number[] };
const millimetres = 1e3;
export function wireChange(change: DestructionChange): WireChange {
  if (change.mine) return { ...change, terrain: [] };
  if (!change.terrain.length) return change;
  const cells: number[] = [];
  let rowX = NaN,
    nextZ = NaN,
    countAt = -1,
    last = 0;
  for (const { key, depth } of change.terrain) {
    const comma = key.indexOf(","),
      x = Number(key.slice(0, comma)),
      z = Number(key.slice(comma + 1));
    if (comma < 0 || !Number.isSafeInteger(x) || !Number.isSafeInteger(z) || !Number.isFinite(depth)) return change;
    if (x !== rowX || z !== nextZ) {
      rowX = x;
      cells.push(x, z, 0);
      countAt = cells.length - 1;
      last = 0;
    }
    const dug = Math.round(depth * millimetres) || 0;
    cells.push(dug - last);
    last = dug;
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
    let dug = 0;
    for (let n = 0; n < count; n++) terrain.push({ key: `${x},${z + n}`, depth: (dug += cells[i++]) / millimetres });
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
  "observing",
  "planning",
  "interact",
  "deployGun",
  "packGun",
  "redeploy",
  "whistle",
  "order",
  "kick",
  "callWave",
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
      (target.shell !== undefined && !shellKinds.includes(target.shell as ShellKind))
    )
      return;
    command[key] = {
      x: target.x,
      z: target.z,
      ...(target.area ? { area: true } : {}),
      ...(key === "artillery" && target.shell ? { shell: target.shell as ShellKind } : {}),
    };
  }
  if (source.shell === "ap" || source.shell === "he") command.shell = source.shell;
  if (source.deploy !== undefined) {
    if (typeof source.deploy !== "string" || !/^(mate:\d{1,2}|[A-Za-z0-9]{1,3})?$/.test(source.deploy)) return;
    command.deploy = source.deploy;
  }
  if (source.valour !== undefined) {
    const order = source.valour;
    if (!record(order) || (order.kind !== "trenchGun" && order.kind !== "strafe" && order.kind !== "iron")) return;
    command.valour = { kind: order.kind };
    if (order.kind === "strafe") {
      if (!numberWithin(order.x, -2000, 2000) || !numberWithin(order.z, -2000, 2000) || !numberWithin(order.yaw, -100, 100)) return;
      Object.assign(command.valour, { x: order.x, z: order.z, yaw: order.yaw });
    }
  }
  if (source.build !== undefined) {
    const { build } = source;
    if (!record(build) || !workKinds.includes(build.kind as WorkKind)) return;
    if (!numberWithin(build.x, -2000, 2000) || !numberWithin(build.z, -2000, 2000) || !numberWithin(build.yaw, -100, 100)) return;
    command.build = { kind: build.kind as WorkKind, x: build.x, z: build.z, yaw: build.yaw };
  }
  if (source.veterans !== undefined) {
    const veterans = readVeterans(source.veterans);
    if (!veterans) return;
    command.veterans = veterans;
  }
  if (source.nameSeed !== undefined) {
    if (!isNameSeed(source.nameSeed)) return;
    command.nameSeed = source.nameSeed;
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
  const { point } = value;
  if (record(point) && numberWithin(point.x, -2000, 2000) && numberWithin(point.z, -2000, 2000)) input.point = { x: point.x, z: point.z };
  if (Number.isSafeInteger(value.watch) && numberWithin(value.watch, 0, 2 * coopMaxTeamSize)) input.watch = value.watch as number;
  // A malformed report is ignored rather than ejecting the player.
  if (Number.isSafeInteger(value.ping) && numberWithin(value.ping, 0, maxReportedPing)) input.ping = value.ping as number;
  if (numberWithin(value.view, 0, 1e9)) input.view = value.view;
  if (value.profile === true) input.profile = true;
  return input;
}
