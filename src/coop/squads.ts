import type { Difficulty } from "../sim-types";
import { saveKeys, saveStore } from "../save-store";
// Open co-op squads: anyone on the live site can raise a squad, which is a
// room with a fresh random name, and bring friends in with its invite link.
// The name is the only key, so it is long enough that nobody guesses one
// (12 letters from 32: about 60 bits), and its shape keeps it apart from the
// private test room and the pipeline's rooms.
export const squadRoomPattern = /^sq-[a-km-np-z2-9]{12}$/;
/** A squad's name as players read it to each other: "sq-abcdefghjkmn" is ABCD-EFGH-JKMN. */
export const squadCode = (room: string) =>
  squadRoomPattern.test(room) ? room.slice(3).toUpperCase().match(/.{4}/g)!.join("-") : undefined;
// The bot difficulties (src/sim-types.ts difficulties), listed here so this file stays light.
const difficulties: readonly Difficulty[] = ["recruit", "regular", "veteran"];
export const difficultyNames: Record<Difficulty, string> = { recruit: "Easy", regular: "Normal", veteran: "Hard" };
export const difficultyHints: Record<Difficulty, string> = {
  recruit: "bots miss more",
  regular: "",
  veteran: "bots are fast and accurate",
};
const alphabet = "abcdefghijkmnpqrstuvwxyz23456789";

export const isSquadRoom = (room: string) => squadRoomPattern.test(room);
// A public battle's room: strangers on both sides, matched by the Play button
// (src/coop/protocol.ts CoopSetup.public). Same alphabet and length as a squad's.
export const battleRoomPattern = /^pb-[a-km-np-z2-9]{12}$/;
export const isBattleRoom = (room: string) => battleRoomPattern.test(room);
/** A new public battle's room name. */
export const newBattleRoom = (random?: (bytes: Uint8Array<ArrayBuffer>) => Uint8Array) => `pb-${newSquadRoom(random).slice(3)}`;

/** A new squad's room name; `random` fills bytes (crypto.getRandomValues in browsers). */
export function newSquadRoom(random: (bytes: Uint8Array<ArrayBuffer>) => Uint8Array = (bytes) => crypto.getRandomValues(bytes)): string {
  const bytes = random(new Uint8Array(12));
  let name = "sq-";
  // 32 letters, so the low five bits of each random byte pick one evenly.
  for (const byte of bytes) name += alphabet[byte & 31];
  return name;
}

/** The landing page's link that raises a squad on this battlefield and side. */
// mode: "domination" or "ctf"; the battlefield's own mode leaves it out.
// join: the page goes straight into the squad once its battlefield is built.
export function squadLink(
  path: string,
  room: string,
  map: string,
  side: string,
  difficulty?: Difficulty,
  mode?: string,
  join = false,
): string {
  const query = new URLSearchParams({
    coop: room,
    map,
    side,
    ...(difficulty ? { difficulty } : {}),
    ...(mode && mode !== "map" ? { mode } : {}),
    ...(join ? { join: "1" } : {}),
  });
  return `${path}?${query}`;
}

// The quick-join list: squads whose first player chose "Open squad" report
// themselves to one lobby object, which lists the ones with a free seat.
export type SquadPhase = "waiting" | "playing" | "ended";
// difficulty: the room's bot difficulty; missing from rooms that predate it.
// mission: it plays its battlefield's mission, not a battle there; missing from rooms that predate it.
export type SquadListing = {
  room: string;
  map: string;
  side: "blue" | "red";
  players: number;
  phase: SquadPhase;
  difficulty?: Difficulty;
  mission?: true;
};
// battles: the public battles going on (since 2026-12-19), for the landing's battle list.
export type SquadList = { squads: SquadListing[]; battles?: BattleListing[]; at: number };
// A squad that hasn't reported for this long has closed or gone quiet.
export const squadListingMs = 150_000;
// A listed room reports any change at once, and at least this often.
export const squadHeartbeatMs = 60_000;
export const squadListSize = 12;
/**
 * What a player reads when online play doesn't answer. Cloudflare refuses a
 * room without a reason the page can see, whether the day's allowance or a
 * spending limit is used up or the network is down, so each says both what it
 * may be and what still works.
 */
export const unanswered = {
  join: "Online play isn't answering. It may be full for today, or your connection dropped. Solo play still works.",
  rejoin: "Online play stopped answering for a minute. It may be full for today, or your connection dropped. Solo play still works.",
  match: "Online play isn't answering. It may be full for today. Try again later, or play solo now.",
};
/** A count off the list, which shows only the first few: "12+" when there may be more. */
export const listedCount = (n: number) => (n >= squadListSize ? `${squadListSize}+` : `${n}`);
const phases: readonly SquadPhase[] = ["waiting", "playing", "ended"];

/** Squads worth showing, best first: free seats, then waiting to start, then the fullest. */
export function openSquads(squads: readonly (SquadListing & { updated: number })[], seats: number, now: number): SquadListing[] {
  return squads
    .filter((s) => now - s.updated < squadListingMs && s.players > 0 && s.players < seats)
    .sort((a, b) => Number(b.phase === "waiting") - Number(a.phase === "waiting") || b.players - a.players || b.updated - a.updated)
    .slice(0, squadListSize)
    .map(({ room, map, side, players, phase, difficulty, mission }) => ({
      room,
      map,
      side,
      players,
      phase,
      ...(difficulties.includes(difficulty as Difficulty) ? { difficulty } : {}),
      ...(mission ? { mission: true } : {}),
    }));
}

/**
 * The open squad a player who wants company on this mission should join, or
 * undefined to raise one: at the level he picked before any other (few
 * play at once), one waiting to start or between goes before one in the thick
 * of it, the fullest first. (A full squad is not listed.)
 */
export const pickSquad = (squads: readonly SquadListing[], map: string, difficulty: Difficulty): SquadListing | undefined =>
  squads
    .filter((s) => s.mission && s.map === map)
    .sort(
      (a, b) =>
        Number((b.difficulty ?? "regular") === difficulty) - Number((a.difficulty ?? "regular") === difficulty) ||
        Number(a.phase === "playing") - Number(b.phase === "playing") ||
        b.players - a.players,
    )[0];

/** A checked listing, or undefined: the room and the browser both read through this. */
export function readListing(value: unknown): SquadListing | undefined {
  if (!value || typeof value !== "object") return;
  const v = value as Record<string, unknown>;
  if (
    typeof v.room !== "string" ||
    !isSquadRoom(v.room) ||
    typeof v.map !== "string" ||
    !/^[a-z-]{1,32}$/.test(v.map) ||
    (v.side !== "blue" && v.side !== "red") ||
    !Number.isInteger(v.players) ||
    (v.players as number) < 1 ||
    (v.players as number) > 8 ||
    !phases.includes(v.phase as SquadPhase)
  )
    return;
  return {
    room: v.room,
    map: v.map,
    side: v.side,
    players: v.players as number,
    phase: v.phase as SquadPhase,
    ...(difficulties.includes(v.difficulty as Difficulty) ? { difficulty: v.difficulty as Difficulty } : {}),
    // A lobby table keeps it as a number.
    ...(v.mission === true || v.mission === 1 ? { mission: true } : {}),
  };
}

export function readSquadList(value: unknown): SquadList {
  const v = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const squads = Array.isArray(v.squads) ? v.squads.flatMap((s) => readListing(s) ?? []).slice(0, squadListSize) : [];
  const battles = Array.isArray(v.battles) ? v.battles.flatMap((b) => readBattleListing(b) ?? []).slice(0, squadListSize) : [];
  return { squads, battles, at: typeof v.at === "number" ? v.at : 0 };
}

export const squadPhaseLabel = (phase: SquadPhase) =>
  phase === "waiting" ? "Waiting to start" : phase === "playing" ? "Fighting · drop in" : "Between rounds";

// Public battles: every pb- room reports itself to the same lobby object, and
// the Play button asks it for a battle with a free seat (worker/squad-lobby.ts).
// seats: every player the battlefield seats (src/coop/protocol.ts roomSeats).
// ends: when the round's clock runs out (the clock players see on their HUD),
// or, between rounds, when the next battle starts; epoch ms, missing while
// the room waits for its first player or from rooms that predate it.
export type BattleListing = { room: string; map: string; players: number; seats: number; phase: SquadPhase; ends?: number };
export type BattleMatch = { room: string; map: string };

/** A checked battle listing, or undefined. */
export function readBattleListing(value: unknown): BattleListing | undefined {
  if (!value || typeof value !== "object") return;
  const v = value as Record<string, unknown>;
  const count = (n: unknown) => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= 64;
  if (
    typeof v.room !== "string" ||
    !isBattleRoom(v.room) ||
    typeof v.map !== "string" ||
    !/^[a-z-]{1,32}$/.test(v.map) ||
    !count(v.players) ||
    !count(v.seats) ||
    !phases.includes(v.phase as SquadPhase)
  )
    return;
  const ends = typeof v.ends === "number" && Number.isFinite(v.ends) && v.ends > 0 ? Math.round(v.ends) : undefined;
  return {
    room: v.room,
    map: v.map,
    players: v.players as number,
    seats: v.seats as number,
    phase: v.phase as SquadPhase,
    ...(ends ? { ends } : {}),
  };
}

/**
 * The battle list on the landing: every public battle that reported lately
 * with someone in it, in the order Play online would fill them (free seats,
 * mid-round, fullest), the full ones last.
 */
export function openBattles(rows: readonly (BattleListing & { updated: number })[], now: number): BattleListing[] {
  return rows
    .filter((b) => now - b.updated < squadListingMs && b.players > 0)
    .sort(
      (a, b) =>
        Number(a.players >= a.seats) - Number(b.players >= b.seats) ||
        Number(a.phase === "ended") - Number(b.phase === "ended") ||
        b.players - a.players ||
        b.updated - a.updated,
    )
    .slice(0, squadListSize)
    .flatMap((b) => readBattleListing(b) ?? []);
}

/** What a battle's row says about its clock: "12 min left", "Next battle in 40 s". */
export function battleTimeLabel(battle: BattleListing, now: number): string {
  if (battle.phase === "waiting") return "Starting";
  const left = battle.ends === undefined ? undefined : Math.max(0, battle.ends - now);
  if (battle.phase === "ended")
    return left === undefined || left < 5_000 ? "Next battle soon" : `Next battle in ${Math.ceil(left / 1000)} s`;
  if (left === undefined) return "Fighting";
  if (left < 60_000) return "Under a minute left";
  return `${Math.ceil(left / 60_000)} min left`;
}

/**
 * The battle a player pressing Play should join: one with a free seat that
 * reported lately, mid-round before one between rounds, the fullest first, so
 * strangers gather in few battles instead of many empty ones. avoid: battles
 * whose players voted this one out (src/coop/fair-play.ts). players: how many
 * go in together; they want one side to have room for them all, which it is
 * sure to have only with nearly twice as many places free. continent: the
 * player's own, "EU": a battle with people on it comes before one across an
 * ocean, whose ping is three times as long, and that one before an empty one.
 */
export function pickBattle(
  rows: readonly (BattleListing & { updated: number; continent?: string | null })[],
  now: number,
  avoid: readonly string[] = [],
  players = 1,
  continent?: string,
): BattleListing | undefined {
  // Nobody knows where a squad that goes online together is, or a battle such a squad began.
  const far = (b: { players: number; continent?: string | null }) =>
    b.players === 0 ? 2 : Number(!!continent && !!b.continent && b.continent !== continent);
  return rows
    .filter((b) => now - b.updated < squadListingMs && b.seats - b.players >= 2 * players - 1 && !avoid.includes(b.room))
    .sort(
      (a, b) =>
        far(a) - far(b) || Number(a.phase === "ended") - Number(b.phase === "ended") || b.players - a.players || b.updated - a.updated,
    )[0];
}

// A player voted out of a public battle (src/coop/fair-play.ts): the Play
// button asks the matchmaker for another battle until the room's ban ends.
const removedForMs = 30 * 60_000;
/** Public battles this browser was voted out of lately (at most a few). */
export function removedFromRooms(now = Date.now(), store = saveStore): string[] {
  const list = store.json<[string, number][]>(saveKeys.removedFrom) ?? [];
  return Array.isArray(list)
    ? list.filter((entry) => Array.isArray(entry) && isBattleRoom(entry[0]) && Number(entry[1]) > now).map(([room]) => room)
    : [];
}
export function rememberRemovedFrom(room: string, now = Date.now(), store = saveStore) {
  if (!isBattleRoom(room)) return;
  const kept = (store.json<[string, number][]>(saveKeys.removedFrom) ?? []).filter(
    (entry) => Array.isArray(entry) && entry[0] !== room && Number(entry[1]) > now,
  );
  store.setJson(saveKeys.removedFrom, [...kept, [room, now + removedForMs]].slice(-3));
}
