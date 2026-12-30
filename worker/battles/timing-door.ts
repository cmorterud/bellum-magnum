import { playerEntry, type BattleServers } from "../battle-place";
import { FortVauxRoom as Room, type Env } from "../coop";
import door from "./door";
import type { BattlesEnv } from "./env";
export * from "./door";

// The door of the copy that times battles (tools/battles-timing-config.mjs):
// the battle servers' own, and rooms in a plain Worker beside them, as players
// get when no server is to be had. Those tell the rest of the game nothing.
const silent = { getByName: () => new Proxy({}, { get: (_, method) => async () => (method === "claimRun" ? "ok" : undefined) }) };

export class TimingRoom extends Room {
  constructor(ctx: DurableObjectState, { BUILD, COOP_SQUADS, COOP_TICK_RATE }: Env) {
    const env = { BUILD, COOP_SQUADS, COOP_TICK_RATE, COOP_ORIGIN: "https://bellummagnum.com" };
    super(ctx, { ...env, SQUAD_LOBBY: silent, WAR_OFFICE: silent, ERROR_WATCH: silent } as unknown as Env);
  }
}

/** How far a battle's line has gone by each step of its way, timed from outside (tools/coop-line.ts). */
async function hop(request: Request, room: string, to: string, battles: BattleServers, env: BattlesEnv) {
  if (to === "edge") return new Response(String((request as { cf?: { colo?: unknown } }).cf?.colo ?? ""));
  if (to === "tried") return new Response((await env.SERVERS.getByName(room).tried()).join("; "));
  if (to === "object") return new Response(await battles.place(room, "", false));
  return battles.fetch(new Request(`http://battles/coop/${room}/setup`));
}

export default {
  async fetch(request, env, ctx) {
    const to = request.headers.get("X-Trial-Hop");
    if (to && env.TRIAL_KEY && request.headers.get("X-Trial-Key") === env.TRIAL_KEY)
      return hop(
        request,
        new URL(request.url).pathname.split("/")[2],
        to,
        (ctx.exports as unknown as { Battles: BattleServers }).Battles,
        env,
      );
    if (request.headers.get("X-Trial-Place") !== "worker") return door.fetch!(request, env, ctx);
    if (!env.TRIAL_KEY || request.headers.get("X-Trial-Key") !== env.TRIAL_KEY) return new Response("Not found", { status: 404 });
    const passed = playerEntry(request);
    passed.headers.delete("X-Trial-Key");
    return env.TIMING_ROOMS.getByName(new URL(request.url).pathname.split("/")[2]).fetch(passed);
  },
} satisfies ExportedHandler<BattlesEnv & { TIMING_ROOMS: DurableObjectNamespace<TimingRoom> }>;
