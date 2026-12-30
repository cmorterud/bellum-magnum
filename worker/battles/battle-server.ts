import { DurableObject } from "cloudflare:workers";
import { entryHeader, type Place } from "../battle-place";
import type { BattlesEnv } from "./env";
import { linksHost } from "./links";
import type { LinksProps, RoomLinks } from "./room-links";
import { cameIn, dataCentre, looked, whereaboutsPoint, type ServerLook, type Whereabouts } from "./server-place";

const port = 8080,
  // A page gives a first join twenty seconds (src/coop/client.ts): a server
  // that isn't up well within them leaves the room to the live Worker.
  startWithinMs = 10_000,
  // The room stays with the live Worker this long once it has gone there, so
  // that friends who arrive together never end up in two battles.
  keptAwayMs = 60_000,
  // A look at the server this often also keeps it running: sockets that only
  // pass through here don't count as use (Cloudflare's docs, "Previews").
  lookEveryMs = 30_000,
  idleStopMs = 5 * 60_000,
  // Looks in a row that found nobody before it is stopped.
  emptyLooks = 2,
  // Two processors, though a room keeps only one busy: with one, full battles
  // ran late in some cities (docs/BATTLE_SERVERS.md). Processor time is charged as
  // used and memory by the size asked for, so it is memory that is kept small.
  size = { vcpu: 2, memoryMib: 1024, diskMb: 2000 };

/** One room's server: starts it, hands the players' sockets on to it, and stops it when they have gone. */
export class BattleServer extends DurableObject<BattlesEnv> {
  // Everything else is in storage: this object is put away between two looks.
  private placing?: Promise<Place>;

  constructor(ctx: DurableObjectState, env: BattlesEnv) {
    super(ctx, env);
    // The timeout doesn't outlast a restart of this object; the server does.
    if (ctx.container?.running) void ctx.blockConcurrencyWhile(() => ctx.container!.setInactivityTimeout(idleStopMs));
  }

  /** Where the room is, starting a server for it if asked and allowed. */
  async place(room: string, build: string, start: boolean): Promise<Place> {
    if (this.placing) return this.placing;
    if (this.ctx.container?.running) return "server";
    const awayUntil = (await this.ctx.storage.get<number>("awayUntil")) ?? 0;
    // Another player's ask may have started one meanwhile.
    if (this.placing) return this.placing;
    if (Date.now() < awayUntil) return "away";
    if (!start) return "nowhere";
    this.placing = this.start(room, build).finally(() => (this.placing = undefined));
    return this.placing;
  }

  async fetch(request: Request) {
    const { pathname } = new URL(request.url),
      entry = request.headers.get(entryHeader);
    if (entry && request.headers.has("Upgrade")) await this.note((seen) => cameIn(seen, entry));
    return this.ctx.container!.getTcpPort(port).fetch(new Request(`http://server${pathname}`, request));
  }

  async alarm() {
    const room = await this.ctx.storage.get<string>("room");
    if (!room) return;
    if (!this.ctx.container?.running) return this.stopped(room);
    let used = true;
    try {
      const answer = await this.ctx.container.getTcpPort(port).fetch(`http://server/used/${room}`, { signal: AbortSignal.timeout(5_000) });
      const look = (await answer.json()) as Pick<ServerLook, "used"> & Partial<ServerLook>;
      used = look.used;
      await this.note((seen) => looked(seen, look));
      if (!(await this.ctx.storage.get("object"))) await this.ctx.storage.put("object", await dataCentre());
    } catch (error) {
      // One slow answer ends no battle; a server that never answers again is of no use to anyone.
      console.warn("Battle server didn't answer", error);
      used = false;
    }
    const empty = used ? 0 : ((await this.ctx.storage.get<number>("empty")) ?? 0) + 1;
    await this.ctx.storage.put("empty", empty);
    if (empty >= emptyLooks) {
      await this.ctx.container.destroy();
      return this.stopped(room);
    }
    await this.account(room);
    await this.ctx.storage.setAlarm(Date.now() + lookEveryMs);
  }

  private async start(room: string, build: string): Promise<Place> {
    const container = this.ctx.container;
    try {
      // Between two deploys the page and this image can be of different builds.
      if (!container || build !== (this.env.BUILD ?? "") || !(await this.book().claim(room))) return this.away();
      const exports = this.ctx.exports as unknown as { RoomLinks: LoopbackServiceStub<RoomLinks> };
      await container.interceptOutboundHttp(linksHost, exports.RoomLinks({ props: { room } satisfies LinksProps }));
      const { COOP_SQUADS = "", COOP_TICK_RATE = "", COOP_TEST_SECONDS = "" } = this.env,
        // Set, so that the room knows it isn't a local test one.
        COOP_ORIGIN = COOP_TEST_SECONDS ? "" : "https://bellummagnum.com",
        env = { BUILD: build, COOP_SQUADS, COOP_TICK_RATE, COOP_ORIGIN, COOP_TEST_SECONDS };
      const vcpu = Number(this.env.COOP_SERVER_CPUS) || size.vcpu;
      container.start({ image: container.images.battle, instance: { ...size, vcpu }, enableInternet: false, env });
      await this.ctx.storage.put({ room, since: Date.now(), empty: 0 });
      await this.ctx.storage.setAlarm(Date.now() + lookEveryMs);
      await container.setInactivityTimeout(idleStopMs);
      await this.ready(container);
      return "server";
    } catch (error) {
      console.error("Battle server didn't start", error);
      await container?.destroy().catch(() => undefined);
      await this.stopped(room).catch(() => undefined);
      return this.away();
    }
  }

  private async ready(container: Container) {
    const until = Date.now() + startWithinMs;
    for (;;) {
      try {
        const answer = await container.getTcpPort(port).fetch("http://server/ready", { signal: AbortSignal.timeout(2_000) });
        await answer.body?.cancel();
        if (answer.ok) return;
      } catch (error) {
        if (!container.running) throw error;
      }
      if (Date.now() > until) throw Error("Not up in time");
      await new Promise((done) => setTimeout(done, 100));
    }
  }

  private async away(): Promise<Place> {
    await this.ctx.storage.put("awayUntil", Date.now() + keptAwayMs);
    return "away";
  }

  private book() {
    return this.env.SERVER_BOOK.getByName("book");
  }

  /** Counts the time since the last count towards the month's. */
  private async account(room: string, done = false) {
    const now = Date.now(),
      since = (await this.ctx.storage.get<number>("since")) ?? now;
    await this.ctx.storage.put("since", now);
    await this.book().ran(room, now - since, done);
  }

  private async note(change: (seen: Whereabouts) => Whereabouts) {
    await this.ctx.storage.put("seen", change((await this.ctx.storage.get<Whereabouts>("seen")) ?? {}));
  }

  private async stopped(room: string) {
    const seen = await this.ctx.storage.get<Whereabouts>("seen");
    const object = await this.ctx.storage.get<string>("object");
    if (seen?.server) this.env.COOP_STATS?.writeDataPoint(whereaboutsPoint(this.ctx.id.toString(), { ...seen, object }));
    await this.account(room, true);
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }
}
