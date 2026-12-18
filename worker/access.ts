import { isBattleRoom, isSquadRoom } from "../src/coop/squads";
import { originAllowed } from "./origins";

// Who may open which co-op room. Kept free of Cloudflare imports so the unit
// tests can run it (worker/access.test.ts).
export interface AccessEnv {
  COOP_ORIGIN?: string;
  COOP_TEST_ROOM?: string;
  // "off" closes open squads (only the private test rooms answer), for a day
  // when the free plan's limits are under strain. Anything else leaves them open.
  COOP_SQUADS?: string;
}

const localOrigins = new Set(["http://127.0.0.1:5173", "http://localhost:5173", "http://127.0.0.1:4173", "http://localhost:4173"]);

// The live test room, plus sibling rooms for the pipeline's live co-op test
// (<room>-ci) and its co-op profiling run (<room>-profile), so CI never joins
// a round real players are in, and the two pipelines never join each other's.
// All need the private room code.
export function liveRoom(env: AccessEnv, room: string) {
  const test = env.COOP_TEST_ROOM ?? "";
  return test.length >= 24 && (room === test || room === `${test}-ci` || room === `${test}-profile`);
}

export const squadsOpen = (env: AccessEnv) => env.COOP_SQUADS?.trim().toLowerCase() !== "off";

/**
 * Whether a browser at `origin` may join or look up `room`. On the live site
 * (COOP_ORIGIN set) that is the private test rooms, any open squad and any public battle; a local
 * Worker serves any room name to the local dev and preview servers.
 */
export function roomAllowed(env: AccessEnv, room: string, origin: string | null, hostname: string): boolean {
  if (env.COOP_ORIGIN) {
    return (
      originAllowed(env.COOP_ORIGIN, origin) && (liveRoom(env, room) || (squadsOpen(env) && (isSquadRoom(room) || isBattleRoom(room))))
    );
  }
  return (hostname === "127.0.0.1" || hostname === "localhost") && origin !== null && localOrigins.has(origin);
}
