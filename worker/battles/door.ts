import { WorkerEntrypoint } from "cloudflare:workers";
import { roomPattern } from "../../src/coop/protocol";
import { placeRoom, playerEntry, type BattleServers } from "../battle-place";
import { waysTo } from "./battle-server";
import type { BattlesEnv } from "./env";
export { BattleServer } from "./battle-server";
export { RoomLinks } from "./room-links";
export { ServerBook } from "./server-book";

/** What the live Worker calls (worker/battle-place.ts). It has already checked who is asking. */
export class Battles extends WorkerEntrypoint<BattlesEnv> {
  async place(room: string, build: string, start: boolean) {
    // This runs where the player who asks comes in, so the ways are his.
    const ways = start ? await waysTo(room, this.env) : [];
    return this.env.SERVERS.getByName(room).place(room, build, start, ways);
  }

  hours() {
    return this.env.SERVER_BOOK.getByName("book").hours();
  }

  async fetch(request: Request) {
    const room = new URL(request.url).pathname.split("/")[2] ?? "",
      { SERVERS } = this.env;
    // Straight to the object whose server it is: a player's line then passes through no other.
    return SERVERS.getByName(await SERVERS.getByName(room).at(room)).fetch(request);
  }
}

// The way in for the timing test alone (.github/workflows/room-trial.yml), on
// a copy of this Worker. Only whoever holds the key gets in; with none set,
// as on the one players use, nobody.
export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url),
      room = pathname.match(/^\/coop\/([^/]+)(\/stats)?$/)?.[1];
    if (!env.TRIAL_KEY || request.headers.get("X-Trial-Key") !== env.TRIAL_KEY) return new Response("Not found", { status: 404 });
    if (!room || !roomPattern.test(room)) return new Response("Room not found", { status: 404 });
    const battles = (ctx.exports as unknown as { Battles: BattleServers }).Battles;
    if ((await placeRoom(battles, room, env.BUILD ?? "", async () => false)) !== "server")
      return new Response("No server", { status: 503 });
    // The live Worker answers this before it asks for a server (worker/room-request.ts).
    if (!pathname.endsWith("/stats") && request.headers.get("Upgrade")?.toLowerCase() !== "websocket")
      return new Response("Expected WebSocket", { status: 426 });
    const passed = playerEntry(request);
    passed.headers.delete("X-Trial-Key");
    return battles.fetch(passed);
  },
} satisfies ExportedHandler<BattlesEnv>;
