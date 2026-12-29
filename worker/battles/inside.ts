import { addressedRequest } from "../battle-place";
import { FortVauxRoom as Room, type Env } from "../coop";
import { linkedEnv } from "./links";

/** The game's own room, with its bindings a request away. */
export class FortVauxRoom extends Room {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, linkedEnv(env));
  }
}

// What runs in the container (server.capnp). Only battle-server.ts reaches it,
// and the live Worker has checked the player before that.
export default {
  async fetch(request, env) {
    const [, kind, name, ask] = new URL(request.url).pathname.split("/");
    if (kind === "ready") return new Response("ready");
    const room = env.COOP_ROOMS.getByName(name);
    if (kind === "used") return Response.json({ used: await room.inUse() });
    if (ask === "setup") return Response.json(await room.currentSetup());
    return room.fetch(addressedRequest(request));
  },
} satisfies ExportedHandler<Env>;
