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
  // Tried in more than one place, a battle waits this long for the others once
  // one server is up, and not at all for one this near.
  othersWithinMs = 1_000,
  nearMs = 8,
  // Timing the ways to them may hold a battle up this long at the most: it only makes the choice better.
  timedWithinMs = 1_500,
  idleStopMs = 5 * 60_000,
  // Servers started for one battle, unless the deploy says fewer. With four, 17 of
  // 20 had one within 3 ms of the object (2026-12-30, docs/BATTLE_SERVERS.md).
  mostTries = 4,
  // Looks in a row that found nobody before it is stopped.
  emptyLooks = 2,
  // Two processors, though a room keeps only one busy: with one, full battles
  // ran late in some cities (docs/BATTLE_SERVERS.md). Processor time is charged as
  // used and memory by the size asked for, so it is memory that is kept small.
  size = { vcpu: 2, memoryMib: 1024, diskMb: 2000 };

/** A server that is up: where, and the round trip from its object, which every player's line makes on top of his way to that object. */
type Up = { location: string; ms: number };

/** Servers started for one battle. */
const triesOf = (env: BattlesEnv) => Math.max(1, Math.min(mostTries, Math.floor(Number(env.COOP_SERVER_TRIES)) || mostTries));
/** The names of the objects that start them: the room's own first. */
const placesFor = (room: string, env: BattlesEnv) => Array.from({ length: triesOf(env) }, (_, i) => (i ? `${room}~${i + 1}` : room));

/**
 * The round trip to each object that may start a server, from where the first
 * player comes in (door.ts). Asked from there, each object is also made near
 * him by itself. Made by the room's own object they all stood beside that one,
 * and when Cloudflare had no server free near it, all four were as far away.
 *
 * Nothing here may cost a player his battle: an object that fails, or is not
 * timed soon, counts as far away, and the servers are started all the same.
 */
export async function waysTo(room: string, env: BattlesEnv): Promise<number[]> {
  const names = placesFor(room, env),
    ways = names.map(() => Infinity);
  const timed = Promise.all(
    names.map(async (name, n) => {
      try {
        const object = env.SERVERS.getByName(name);
        // The first also makes the object.
        for (let i = 0; i < 4; i++) {
          const asked = Date.now();
          await object.here();
          if (i) ways[n] = Math.min(ways[n], Date.now() - asked);
        }
      } catch (error) {
        console.warn("A battle server's object didn't answer", error);
      }
    }),
  );
  let limit: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([timed, new Promise((done) => (limit = setTimeout(done, timedWithinMs)))]);
  clearTimeout(limit);
  return [...ways];
}

/**
 * One room's server: starts it, hands the players' sockets on to it, and stops it when they have gone.
 *
 * Cloudflare promises neither to run a server near its object nor to say where
 * it will: from Los Angeles, one battle's ran in San Jose and the next one's in
 * Dallas, 40 ms further (2026-12-30). So the room's own object has a few
 * others start one too (COOP_SERVER_TRIES), named after the room, and keeps the
 * one with the shortest way from the first player through its object to it.
 * `at` in its storage is the name of the one that has the battle.
 */
export class BattleServer extends DurableObject<BattlesEnv> {
  // Everything else is in storage: this object is put away between two looks.
  private placing?: Promise<Place>;
  private unwanted = false;

  constructor(ctx: DurableObjectState, env: BattlesEnv) {
    super(ctx, env);
    // The timeout doesn't outlast a restart of this object; the server does.
    if (ctx.container?.running) void ctx.blockConcurrencyWhile(() => ctx.container!.setInactivityTimeout(idleStopMs));
  }

  /** Answers at once, to be timed. */
  here(): void | Promise<void> {}

  /** Where the room is, starting a server for it if asked and allowed. ways: the first player's round trip to each object that may start one. */
  async place(room: string, build: string, start: boolean, ways: number[] = []): Promise<Place> {
    if (this.placing) return this.placing;
    const at = await this.at(room);
    if (this.placing) return this.placing;
    if (at === room ? this.runs() : await this.other(at).runs()) return "server";
    const awayUntil = (await this.ctx.storage.get<number>("awayUntil")) ?? 0;
    // Another player's ask may have started one meanwhile.
    if (this.placing) return this.placing;
    if (Date.now() < awayUntil) return "away";
    if (!start) return "nowhere";
    this.placing = this.start(room, build, ways).finally(() => (this.placing = undefined));
    return this.placing;
  }

  /** The name of the object whose server has the room's battle. */
  async at(room: string) {
    return (await this.ctx.storage.get<string>("at")) ?? room;
  }

  /** Where servers were tried for it, and how far each was, for the timing test. */
  async tried() {
    return (await this.ctx.storage.get<string[]>("tried")) ?? [];
  }

  runs() {
    return !!this.ctx.container?.running;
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
    // One started before this was written has no name.
    const name = (await this.ctx.storage.get<string>("name")) ?? room;
    if (!this.ctx.container?.running) return this.stopped(name);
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
      return this.stopped(name);
    }
    await this.account(name);
    await this.ctx.storage.setAlarm(Date.now() + lookEveryMs);
  }

  /** Starts servers in as many places as the deploy says and keeps the nearest. */
  private async start(room: string, build: string, ways: number[]): Promise<Place> {
    // Between two deploys the page and this image can be of different builds.
    if (!this.ctx.container || build !== (this.env.BUILD ?? "")) return this.away();
    await this.ctx.storage.delete(["at", "tried"]);
    const names = placesFor(room, this.env),
      // One that couldn't be timed is taken only when no other is up.
      way = names.map((_, i) => Math.min(ways[i] ?? 0, 10_000)),
      up = await nearest(
        names.map((name) => (name === room ? this.open(room, name) : this.other(name).open(room, name))),
        way,
      );
    const tried = up.map((one, i) => (one ? `${one.location} ${way[i]}+${one.ms} ms` : `none ${way[i]}`)),
      best = up.reduce((b, one, i) => (one && (b < 0 || way[i] + one.ms < way[b] + up[b]!.ms) ? i : b), -1);
    if (best >= 0) await this.ctx.storage.put({ at: names[best], tried });
    // Nobody waits for the others to stop.
    for (const [i, name] of names.entries())
      if (i !== best) this.ctx.waitUntil((name === room ? this.close() : this.other(name).close()).catch(() => undefined));
    if (best < 0) return this.away();
    await (best ? this.other(names[best]).chosen(tried) : this.chosen(tried));
    return "server";
  }

  /** Starts a server here, answering when it is up. name: this object's own. */
  async open(room: string, name: string): Promise<Up | undefined> {
    const container = this.ctx.container!;
    this.unwanted = false;
    try {
      if (!(await this.book().claim(name))) return undefined;
      const exports = this.ctx.exports as unknown as { RoomLinks: LoopbackServiceStub<RoomLinks> };
      await container.interceptOutboundHttp(linksHost, exports.RoomLinks({ props: { room } satisfies LinksProps }));
      const { COOP_SQUADS = "", COOP_TICK_RATE = "", COOP_TEST_SECONDS = "" } = this.env,
        // Set, so that the room knows it isn't a local test one.
        COOP_ORIGIN = COOP_TEST_SECONDS ? "" : "https://bellummagnum.com",
        env = { BUILD: this.env.BUILD ?? "", COOP_SQUADS, COOP_TICK_RATE, COOP_ORIGIN, COOP_TEST_SECONDS };
      const vcpu = Number(this.env.COOP_SERVER_CPUS) || size.vcpu;
      await this.ctx.storage.put({ room, name, since: Date.now(), empty: 0 });
      if (this.unwanted) throw Error("Another is nearer");
      container.start({ image: container.images.battle, instance: { ...size, vcpu }, enableInternet: false, env });
      await this.ctx.storage.setAlarm(Date.now() + lookEveryMs);
      await container.setInactivityTimeout(idleStopMs);
      return await this.ready(container);
    } catch (error) {
      if (!this.unwanted) console.error("Battle server didn't start", error);
      await container.destroy().catch(() => undefined);
      await this.stopped(name).catch(() => undefined);
      return undefined;
    }
  }

  /** The battle is this one's: it has the time until the first player joins to warm up. */
  async chosen(tried: string[]) {
    await this.note((seen) => ({ ...seen, tried }));
    this.ctx.waitUntil(this.ask("warm").catch(() => undefined));
  }

  /** Another was nearer. */
  async close() {
    this.unwanted = true;
    const name = await this.ctx.storage.get<string>("name");
    if (!name) return;
    await this.ctx.container?.destroy().catch(() => undefined);
    await this.stopped(name);
  }

  /** Its battle ended in another object's server: nothing is left to remember. */
  async over(name: string) {
    if (!this.placing && (await this.at("")) === name) await this.ctx.storage.deleteAll();
  }

  private async ask(what: string) {
    const answer = await this.ctx.container!.getTcpPort(port).fetch(`http://server/${what}`, { signal: AbortSignal.timeout(2_000) });
    if (!answer.ok) throw Error(`The server said ${answer.status}`);
    return answer.text();
  }

  /** Waits until it answers, then times it. */
  private async ready(container: Container): Promise<Up> {
    const until = Date.now() + startWithinMs;
    for (;;) {
      try {
        const location = await this.ask("ready");
        let ms = Infinity;
        for (let i = 0; i < 4; i++) {
          const asked = Date.now();
          await this.ask("ready");
          ms = Math.min(ms, Date.now() - asked);
        }
        return { location, ms };
      } catch (error) {
        if (!container.running) throw error;
      }
      if (Date.now() > until) throw Error("Not up in time");
      await new Promise((done) => setTimeout(done, 100));
    }
  }

  private other(name: string) {
    return this.env.SERVERS.getByName(name);
  }

  private async away(): Promise<Place> {
    await this.ctx.storage.put("awayUntil", Date.now() + keptAwayMs);
    return "away";
  }

  private book() {
    return this.env.SERVER_BOOK.getByName("book");
  }

  /** Counts the time since the last count towards the month's. */
  private async account(name: string, done = false) {
    const now = Date.now(),
      since = (await this.ctx.storage.get<number>("since")) ?? now;
    await this.ctx.storage.put("since", now);
    await this.book().ran(name, now - since, done);
  }

  private async note(change: (seen: Whereabouts) => Whereabouts) {
    await this.ctx.storage.put("seen", change((await this.ctx.storage.get<Whereabouts>("seen")) ?? {}));
  }

  private async stopped(name: string) {
    const seen = await this.ctx.storage.get<Whereabouts>("seen"),
      room = await this.ctx.storage.get<string>("room"),
      object = await this.ctx.storage.get<string>("object");
    if (seen?.server) this.env.COOP_STATS?.writeDataPoint(whereaboutsPoint(this.ctx.id.toString(), { ...seen, object }));
    await this.account(name, true);
    await this.ctx.storage.deleteAlarm();
    // Not "at": the battle may go on in another object's server, or be about to.
    if (!this.placing && (await this.at(name)) === name) await this.ctx.storage.deleteAll();
    else await this.ctx.storage.delete(["room", "name", "since", "empty", "seen", "object"]);
    if (room && room !== name) await this.other(room).over(name);
  }
}

/** What each came to: all of them, or those that are up soon after the first, or by the time one is near. */
async function nearest(opening: Promise<Up | undefined>[], way: number[]): Promise<(Up | undefined)[]> {
  const up: (Up | undefined)[] = opening.map(() => undefined),
    shortest = Math.min(...way);
  await new Promise<void>((done) => {
    let left = opening.length;
    for (const [i, one] of opening.entries())
      void one
        .catch(() => undefined)
        .then((answer) => {
          up[i] = answer;
          if (!--left || (answer && way[i] + answer.ms <= shortest + nearMs)) done();
          else if (answer) setTimeout(done, othersWithinMs);
        });
  });
  return up;
}
