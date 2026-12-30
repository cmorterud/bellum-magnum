import { roomPattern } from "../src/coop/protocol";
import { isBattleRoom, isSquadRoom } from "../src/coop/squads";
import { RateLimit } from "../src/war-tally";
import { liveRoom, roomAllowed, squadsOpen } from "./access";
import { askAgain } from "./ask-again";
import { findRoom } from "./battle-place";
import type { Env } from "./coop";
import { callerAddress, overLimit } from "./limits";
import { requestOrigin } from "./origins";
import { withPlayerCodes } from "./player-codes";

// One address may open this many squad connections (joins, rejoins and
// setup lookups) in ten minutes: plenty for a few people behind one router
// reconnecting through a bad evening, too few to churn through rooms.
const squadJoins = new RateLimit(60, 10 * 60_000);

/** The Worker's /coop/<room> addresses: joining a room, asking what it is fighting, and how it is keeping up. */
export async function roomRequest(request: Request, env: Env, later: (work: Promise<unknown>) => void = () => {}): Promise<Response> {
  const url = new URL(request.url);
  // GET /coop/<room>/stats: how the room is keeping up. Knowing the room's
  // name is the key, as it is for joining; it shows timings and counts only.
  const statsRoom = url.pathname.match(/^\/coop\/([^/]+)\/stats$/)?.[1];
  if (statsRoom && request.method === "GET") {
    const allowed = env.COOP_ORIGIN
      ? liveRoom(env, statsRoom) || (squadsOpen(env) && (isSquadRoom(statsRoom) || isBattleRoom(statsRoom)))
      : url.hostname === "127.0.0.1" || url.hostname === "localhost";
    if (!allowed || !roomPattern.test(statsRoom)) return new Response("Room not found", { status: 404 });
    // Each look wakes the room, so lookups are counted per address (the
    // pipeline's private rooms aside: its profile run polls them).
    if (!liveRoom(env, statsRoom) && (await overLimit(env.COOP_STATS_LIMIT, `stats:${callerAddress(request)}`)))
      return new Response("Too many lookups from this address. Wait a minute.", { status: 429 });
    return (await findRoom(env, statsRoom, false)).fetch(request);
  }
  const [, room, ask] = url.pathname.match(/^\/coop\/([^/]+)(?:\/(setup|soon))?$/) ?? [];
  if (!room || !roomPattern.test(room)) return new Response("Room not found", { status: 404 });
  if (!ask && request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
    return new Response("WebSocket required", { status: 426 });
  }
  if (ask && request.method !== (ask === "soon" ? "POST" : "GET")) return new Response("Method not allowed", { status: 405 });
  const origin = requestOrigin(request);
  if (!roomAllowed(env, room, origin, url.hostname)) return new Response("Room unavailable", { status: 403 });
  if (env.COOP_ORIGIN && !liveRoom(env, room)) {
    const address = callerAddress(request);
    // Cloudflare's limiter holds across the Worker's copies in a location;
    // the in-memory one also catches a slower churn within one copy.
    if ((await overLimit(env.COOP_JOIN_LIMIT, `join:${address}`)) || !squadJoins.take(address, Date.now()))
      return new Response("Too many squad connections from this address. Try again in a few minutes.", { status: 429 });
  }
  if (!ask) return (await findRoom(env, room, true)).fetch(await withPlayerCodes(request, env, room));
  // A page that joins by itself says so as it opens (src/boot.ts): a new battle's
  // server starts while the page loads the battlefield, not after.
  if (ask === "soon") {
    later(findRoom(env, room, true));
    return new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": origin! } });
  }
  // What the room is fighting, so an invite page opened without it (or on
  // another battlefield or side) can follow before anyone picks a kit.
  const answer = await askAgain(async () => (await findRoom(env, room, false)).currentSetup(), "Room setup");
  return Response.json(
    { setup: answer },
    { headers: { "Access-Control-Allow-Origin": origin!, "Cache-Control": "no-store", Vary: "Origin" } },
  );
}
