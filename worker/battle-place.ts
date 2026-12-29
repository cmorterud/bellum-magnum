import type { Env } from "./coop";
import type { ServerHours } from "./plan-use";

/** Where a room is: on its server, kept by the live Worker for now, or not open yet. */
export type Place = "server" | "away" | "nowhere";
export interface BattleServers {
  place(room: string, build: string, start: boolean): Promise<Place>;
  fetch(request: Request): Promise<Response>;
  /** How long servers have run this month, for the owner's page. */
  hours(): Promise<ServerHours>;
}

// Online battles run on servers of their own (docs/BATTLE_SERVERS.md). The
// live Worker keeps the room itself, as before 2026-12-29, when servers are
// switched off, all taken, of another build, or don't start.
export interface BattlePlaceEnv {
  BATTLES?: BattleServers;
  // "off" keeps every new room in the live Worker.
  COOP_SERVERS?: string;
}

/** Asks for a server, unless the room is already open in the live Worker. */
export async function placeRoom(
  battles: Pick<BattleServers, "place">,
  room: string,
  build: string,
  openHere: () => Promise<boolean>,
): Promise<Place> {
  const place = await battles.place(room, build, false);
  if (place !== "nowhere") return place;
  return (await openHere()) ? "away" : battles.place(room, build, true);
}

const playerHeader = "X-Player-Address";
/** The Cloudflare data centre a player came in through, as its airport's code ("DTW"): where they are, very roughly. */
export const entryHeader = "X-Player-Entry";
/** The request with the player's address, and the way they came in, where they survive being passed on. */
export function playerAddress(request: Request): Request {
  const passed = new Request(request);
  passed.headers.delete(playerHeader);
  const address = request.headers.get("CF-Connecting-IP");
  if (address) passed.headers.set(playerHeader, address);
  passed.headers.delete(entryHeader);
  const entry = (request as { cf?: { colo?: unknown } }).cf?.colo;
  if (typeof entry === "string") passed.headers.set(entryHeader, entry);
  return passed;
}
/** And as the room reads it. */
export function addressedRequest(request: Request): Request {
  const passed = new Request(request);
  const address = passed.headers.get(playerHeader);
  if (address) passed.headers.set("CF-Connecting-IP", address);
  return passed;
}

type Room = { fetch(request: Request): Promise<Response>; currentSetup(): Promise<unknown> };

/** The room to pass a request to. Only a join opens one; a look never starts a server. */
export async function findRoom(env: Env, room: string, join: boolean): Promise<Room> {
  const here = env.COOP_ROOMS.getByName(room);
  const { BATTLES: battles } = env;
  if (!battles) return here;
  try {
    // Switched off, a battle that is already on a server still ends there.
    const opens = join && env.COOP_SERVERS?.trim().toLowerCase() !== "off";
    const place = opens
      ? await placeRoom(battles, room, env.BUILD ?? "", () => here.inUse())
      : await battles.place(room, env.BUILD ?? "", false);
    if (place !== "server") return here;
  } catch (error) {
    console.error("Battle servers out of reach", error);
    return here;
  }
  return {
    fetch: (request) => battles.fetch(playerAddress(request)),
    currentSetup: async () => (await battles.fetch(new Request(`http://battles/coop/${room}/setup`))).json(),
  };
}
