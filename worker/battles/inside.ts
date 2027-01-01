import { FortVauxRoom as Room, type Env } from "../coop";
import { linkedEnv } from "./links";
import { serverLine, serverPlace, type RoomStatus, type ServerLook, type ServerPlaceEnv } from "./server-place";
import { endWarmUp, warmUp } from "./warm-up";

/** The game's own room, with its bindings a request away. */
export class FortVauxRoom extends Room {
  constructor(ctx: DurableObjectState, env: Env & ServerPlaceEnv) {
    super(ctx, { ...linkedEnv(env, endWarmUp), SERVER_PLACE: serverLine(env) });
  }
}

// What runs in the container (server.capnp). Only battle-server.ts reaches it,
// and the live Worker has checked the player before that.
export default {
  async fetch(request, env, ctx) {
    const [, kind, name, ask] = new URL(request.url).pathname.split("/");
    if (kind === "ready") return new Response(env.CLOUDFLARE_LOCATION || "somewhere");
    if (kind === "warm") {
      ctx.waitUntil(warmUp());
      return new Response("warming");
    }
    const room = env.COOP_ROOMS.getByName(name),
      stats = async () => ({ ...((await (await room.fetch("http://room/stats")).json()) as RoomStatus), server: serverPlace(env) });
    if (kind === "used") {
      const { map, pings, server } = await stats();
      return Response.json({ used: await room.inUse(), map, pings, server } satisfies ServerLook);
    }
    if (ask === "stats") return Response.json(await stats(), { headers: { "Cache-Control": "no-store" } });
    if (ask === "setup") return Response.json(await room.currentSetup());
    return room.fetch(request);
  },
} satisfies ExportedHandler<Env & ServerPlaceEnv>;
