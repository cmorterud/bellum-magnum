import { WorkerEntrypoint } from "cloudflare:workers";
import type { BattlesEnv } from "./env";
import { linkCalls, type LinkName } from "./links";

export type LinksProps = { room: string };

/** Answers what a room on a server of its own asks of the rest of the game (links.ts). A room speaks only for itself. */
export class RoomLinks extends WorkerEntrypoint<BattlesEnv, LinksProps> {
  async fetch(request: Request) {
    const [, name, method] = new URL(request.url).pathname.split("/") as [string, LinkName, string];
    if (request.method !== "POST" || !Object.hasOwn(linkCalls, name) || !(linkCalls[name] as readonly string[]).includes(method))
      return new Response("Not found", { status: 404 });
    const args = (await request.json()) as unknown[];
    if (name === "SQUAD_LOBBY" && method !== "match" && args[0] !== this.ctx.props.room)
      return new Response("Another room", { status: 403 });
    // The copy that times battles tells the game nothing: not its lists, its counts nor its statistics.
    if (this.env.TRIAL_KEY) return Response.json({ value: method === "claimRun" ? "ok" : undefined });
    if (name === "COOP_STATS" || name === "FIELD_REPORTS") {
      this.env[name]?.writeDataPoint(args[0] as AnalyticsEngineDataPoint);
      return Response.json({});
    }
    const id = { SQUAD_LOBBY: "lobby", WAR_OFFICE: "war", ERROR_WATCH: "errors" }[name];
    const stub = this.env[name].getByName(id) as unknown as Record<string, (...args: unknown[]) => Promise<unknown>>;
    return Response.json({ value: await stub[method](...args) });
  }
}
