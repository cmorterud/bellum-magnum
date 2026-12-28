// One automatic player of tools/full-battle.mjs: the real CoopClient and the
// page's own copy of the battle (src/app/coop-session.ts), over a real
// connection, with nothing drawn. He plays like a page: he walks to the flags
// and shoots, votes for the next battlefield, builds it for a while and comes
// back to his place. His line to the server (Line) adds his distance and can
// cut him off, as Wi-Fi does.
import { createRequire } from "node:module";
import type { NetConnectOpts, Socket } from "node:net";
import type { Loadout } from "../src/loadouts";

type Side = typeof import("./coop-sim-side");
type Client = InstanceType<Side["CoopClient"]>;
type Game = InstanceType<Side["Game"]>;
type MapId = Parameters<Side["battleSetup"]>[0];

const kits: readonly Loadout[] = ["rifleman", "marksman", "support", "medic"];
const random = (from: number, to: number) => from + Math.random() * (to - from);

// Node's own WebSocket opens its connections through here, so a line can break one as Wi-Fi does.
const net = createRequire(import.meta.url)("node:net") as typeof import("node:net");
const lines = new Map<string, Line>();
const open = net.connect as (options: NetConnectOpts & { port: number | string }) => Socket;
net.connect = ((options: Parameters<typeof open>[0]) => {
  const line = lines.get(String(options.port));
  return line ? line.connect(options) : open(options);
}) as typeof net.connect;

/**
 * A player's road to the server: everything arrives his one-way time later, in
 * order. Each has a port of his own, which says whose connection it is
 * and is only made up: the connection goes to the server. (A relay between the two did the same for a third of all
 * the time the players took, and four cores were too few for 32 of them.)
 */
export class Line {
  private readonly sockets = new Set<Socket>();
  /** Until when no new connection is answered, and until when nothing gets through an old one. */
  private cutUntil = 0;
  private stalledUntil = 0;
  readonly down = new Delay(this);
  readonly up = new Delay(this);
  constructor(
    private readonly server: number,
    /** The port his page thinks the server is at. */
    readonly port: number,
    readonly oneWayMs: number,
  ) {
    lines.set(String(port), this);
  }
  get stalled() {
    return this.stalledUntil;
  }
  connect(options: Parameters<typeof open>[0]) {
    if (Date.now() < Math.max(this.cutUntil, this.stalledUntil)) {
      const none = new net.Socket();
      process.nextTick(() => none.destroy(Error("no connection")));
      return none;
    }
    const socket = open({ ...options, port: this.server });
    this.sockets.add(socket);
    socket.on("close", () => this.sockets.delete(socket));
    return socket;
  }
  /** A page that can't keep up takes no more in, so the room sees it is behind, as it would a browser. */
  hold(on: boolean) {
    for (const socket of this.sockets)
      if (on) socket.pause();
      else socket.resume();
  }
  /** The connection breaks, and stays broken for this long. */
  cut(ms: number) {
    this.cutUntil = Date.now() + ms;
    this.up.clear();
    this.down.clear();
    for (const socket of this.sockets) socket.resetAndDestroy();
  }
  /** Nothing gets through for this long, but nobody is told: what was sent arrives in one lump afterwards. */
  stall(ms: number) {
    this.stalledUntil = Date.now() + ms;
  }
  static at(port: string) {
    return lines.get(port);
  }
}
class Delay {
  private queue: { due: number; run: () => void }[] = [];
  private last = 0;
  private waiting = false;
  private held = false;
  constructor(private readonly line: Line) {}
  add(run: () => void) {
    // A few ms of jitter, and now and then a spike, as on a home connection.
    const { oneWayMs } = this.line,
      jitter = -Math.log(1 - Math.random()) * oneWayMs * 0.08 + (Math.random() < 0.003 ? Math.random() * 120 : 0);
    this.last = Math.max(this.last, Date.now() + oneWayMs + jitter);
    this.queue.push({ due: this.last, run });
    if (this.queue.length > 240 && !this.held) this.line.hold((this.held = true));
    this.wait();
  }
  clear() {
    this.queue = [];
    this.held = false;
  }
  // One timer a direction: separate ones for each message may fire out of order.
  private wait() {
    if (this.waiting || !this.queue.length) return;
    this.waiting = true;
    setTimeout(
      () => {
        this.waiting = false;
        while (this.queue.length && Math.max(this.queue[0].due, this.line.stalled) <= Date.now()) this.queue.shift()!.run();
        if (this.held && this.queue.length < 60) this.line.hold((this.held = false));
        this.wait();
      },
      Math.max(1, Math.max(this.queue[0].due, this.line.stalled) - Date.now()),
    );
  }
}

export type PlayerReport = {
  id: number;
  seat?: number;
  state: Player["state"];
  map?: string;
  round: number;
  tick: number;
  phase?: string;
  rounds: { round: number; map: string; winner: unknown; kills: number; deaths: number; metres: number }[];
  snapshots: number;
  bytes: number;
  latencyMs?: number;
  gaps: { over250: number; over1000: number; worstMs: number };
  resyncs: number;
  /** His connection is gone, and his page knows it. */
  cutOff?: boolean;
  reconnects: number;
  problems: string[];
};

export class Player {
  state: "away" | "loading" | "in" = "away";
  readonly problems: string[] = [];
  readonly report: PlayerReport;
  private client?: Client;
  private game?: Game;
  private token?: string;
  private map?: MapId;
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private voted = -1;
  private moving = false;
  private pilot: ReturnType<Side["fresh"]>;
  private accumulator = 0;
  private lastFrame = 0;
  private frames = 0;
  private lastMessage = 0;
  private walked = 0;
  private at?: { x: number; z: number };
  // Until when a lost connection is the plan's doing (see cut).
  private excusedUntil = 0;
  private lostAt = 0;
  private readonly kit: Loadout;

  constructor(
    readonly id: number,
    private readonly side: Side,
    private readonly line: Line,
    private readonly room: string,
    /** Where this player wants the battle to go, by round. */
    private readonly wants: (round: number) => string | undefined,
    /** Something every page of the battle must agree on, for the driver to compare. */
    private readonly agree: (key: string, value: string) => void,
    private readonly loadMs: readonly [number, number],
  ) {
    this.kit = kits[id % kits.length];
    this.pilot = side.fresh();
    this.report = {
      id,
      state: "away",
      round: 0,
      tick: -1,
      rounds: [],
      snapshots: 0,
      bytes: 0,
      gaps: { over250: 0, over1000: 0, worstMs: 0 },
      resyncs: 0,
      reconnects: 0,
      problems: this.problems,
    };
  }

  private later(ms: number, run: () => void) {
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      run();
    }, ms);
    this.timers.add(timer);
  }
  private problem(text: string) {
    if (this.problems.length < 20) this.problems.push(`${text} (${this.map}, round ${this.report.round}, tick ${this.report.tick})`);
  }

  /**
   * Builds the battlefields he will fight on before anything is timed: on a
   * page of its own that holds nobody up, but here several players share a process.
   */
  async prepare(maps: readonly string[]) {
    const { side } = this;
    for (const map of maps as MapId[]) {
      const { map: built } = await side.loadCoopBattle(map, side.battleSetup(map).mode);
      // Its fingerprint, which the page's join carries, is taken before anything digs in it.
      side.coopMapRevision(built);
      new side.Game(new side.WorldCollision(built), true, 1, 1, undefined, { map: built });
    }
  }

  /** Opens the battle's page on this battlefield, which takes a while to build, and joins. */
  async enter(map: MapId, loadMs = random(...this.loadMs)) {
    this.state = "loading";
    this.map = map;
    this.game = undefined;
    const { side } = this;
    const { map: built, mode } = await side.loadCoopBattle(map, side.battleSetup(map).mode);
    const setup = { ...side.battleSetup(map), mode };
    // A page that has just been opened finds the ground whole; a new battle makes it so.
    new side.Game(new side.WorldCollision(built), true, 1, 1, undefined, { map: built });
    this.later(loadMs, () => {
      this.state = "in";
      this.moving = false;
      this.lastFrame = this.accumulator = 0;
      this.lastMessage = 0;
      // The client keeps its seat's token in the tab's own storage; this one belongs to the player.
      Object.assign(globalThis, {
        sessionStorage: {
          getItem: () => this.token ?? null,
          setItem: () => {},
          removeItem: () => {},
        },
      });
      this.client = new side.CoopClient(
        new URL(`ws://127.0.0.1:${this.line.port}/coop/${this.room}`),
        this.kit,
        this.callbacks(built),
        built,
        setup,
      );
    });
  }

  heard(data: string) {
    const now = performance.now(),
      { report } = this;
    // The token, as the page's own storage would keep it.
    if (data.startsWith('{"type":"waiting"')) {
      this.token = JSON.parse(data).token;
      this.lastMessage = 0;
    }
    if (!data.startsWith('{"type":"state"')) return;
    report.snapshots++;
    report.bytes += data.length;
    if (this.lastMessage && report.phase === "playing" && Date.now() > this.excusedUntil) {
      const gap = now - this.lastMessage;
      if (gap > 250) report.gaps.over250++;
      if (gap > 1000) report.gaps.over1000++;
      report.gaps.worstMs = Math.max(report.gaps.worstMs, Math.round(gap));
    }
    this.lastMessage = now;
  }

  private callbacks(map: Game["map"]): ConstructorParameters<Side["CoopClient"]>[2] {
    const { side, report } = this;
    return {
      waiting: () => {},
      state: ({ state, local, events, history, honours }, newRound) => {
        const client = this.client!;
        // The page of another battlefield: the room should have sent it on before this.
        if (state.setup.map !== map.id) {
          this.problem(`sent a round on ${state.setup.map} while on ${map.id}, moving: ${this.moving}`);
          return;
        }
        if (newRound || !this.game) {
          this.game = new side.Game(new side.WorldCollision(map), true, state.duration, 12345, undefined, {
            map,
            humanPlayerIds: [...(state.humans ?? [])],
            teamSize: state.teamSize,
            tanks: state.setup.tanks,
            rain: state.setup.rain,
            humanTeam: state.setup.side,
            humanSides: side.seatSides(state.setup),
          });
          this.pilot = side.fresh();
          this.walked = 0;
          this.at = undefined;
          this.lostAt = 0;
        }
        const { game } = this;
        game.humanPlayerIds.splice(0, Infinity, ...(state.humans ?? []));
        game.localPlayerId = client.seat!;
        // He looks at everybody else ten times a second, as 32 of them share one
        // machine; he unpacks every snapshot, and sees himself and the ground in each.
        if (newRound || state.phase !== game.phase || (state.tick % 3 === 0 && Number.isInteger(state.tick)))
          side.applyCoopSnapshot(game, state, local);
        else {
          game.tick = state.tick;
          game.players[client.seat!] = side.decodeSoldier(state.players[client.seat!], local);
        }
        const changes = events.flatMap((e) => (e.type === "destruction" ? [e.change] : []));
        if (
          !side.applyCoopDestruction(game, history ? [...history, ...changes] : changes) ||
          game.map.destruction!.revision < state.world
        ) {
          report.resyncs++;
          this.problem(`the ground fell out of step (${game.map.destruction!.revision} of ${state.world})`);
          client.resync();
          return;
        }
        this.lostAt = 0;
        report.round = client.round;
        report.seat = client.seat;
        report.map = map.id;
        report.tick = state.tick;
        const me = game.localPlayer;
        if (!me) {
          this.problem(`no soldier for seat ${client.seat} of ${game.players.length}`);
          return;
        }
        if (!game.humanPlayerIds.includes(client.seat!) && state.phase === "playing") this.problem("his soldier is a bot");
        if (this.at && me.hp > 0) {
          const step = Math.hypot(me.x - this.at.x, me.z - this.at.z);
          if (step < 2) this.walked += step;
        }
        this.at = { x: me.x, z: me.z };
        // Every ten seconds each page says how the battle stands; they must all say the same.
        if (state.tick % 300 === 0)
          this.agree(
            `${client.round}:${state.tick}`,
            JSON.stringify([
              map.id,
              state.scores,
              state.world,
              game.sectors.map((s) => s.owner),
              state.phase === "playing" && game.humanPlayerIds.join(),
            ]),
          );
        if (state.phase === "ended" && report.phase !== "ended") {
          if (!honours) this.problem("no honours at the end");
          report.rounds.push({
            round: client.round,
            map: map.id,
            winner: state.winner,
            kills: me.kills,
            deaths: me.deaths,
            metres: Math.round(this.walked),
          });
          this.agree(`${client.round}:end`, JSON.stringify([map.id, state.winner, state.scores, state.tick]));
        }
        report.phase = state.phase;
      },
      rematch: (packet) => {
        const client = this.client!;
        if (this.moving) return;
        if (packet.ballot) {
          if (this.voted === packet.round) return;
          this.voted = packet.round;
          const choice = packet.ballot.choices.findIndex((c) => c.map === this.wants(packet.round));
          // A few never vote.
          if (this.id % 8 !== 7) this.later(random(500, 6000), () => client.ballot(Math.max(0, choice)));
          return;
        }
        if (packet.setup.map !== map.id) {
          // As the page does: the result stands for three seconds, then the next battlefield's page opens.
          this.moving = true;
          this.later(3000, () => {
            this.drop();
            void this.enter(packet.setup.map);
          });
          return;
        }
        if (!packet.ready[client.seat!]) client.rematch(this.kit);
      },
      reconnecting: () => {
        report.reconnects++;
        this.lostAt = Date.now();
        if (Date.now() > this.excusedUntil) this.problem("lost the connection");
      },
      restarted: () => this.problem("the room forgot him"),
      error: (message, setup) => {
        // The battle has moved on since he picked it: his page opens the battlefield it is at now.
        if (setup && setup.map !== map.id) {
          this.client = undefined;
          void this.enter(setup.map);
          return;
        }
        // Every place is taken or being kept for somebody: he tries again later, as a friend with a link would.
        if (!message.startsWith("This battle is full")) this.problem(`put out: ${message}`);
        this.client = undefined;
        this.forget();
      },
    };
  }

  /** The page goes away without a word: closed, or on its way to another battlefield. */
  private drop() {
    const client = this.client as unknown as { closed: boolean; socket?: WebSocket; disconnect(): void } | undefined;
    client?.disconnect();
    this.client = undefined;
  }
  private forget() {
    for (const timer of this.timers) clearTimeout(timer);
    this.timers.clear();
    this.state = "away";
    this.game = undefined;
    this.report.phase = undefined;
  }
  /** Leaves by the button. */
  leave() {
    this.client?.leave();
    this.client = undefined;
    this.token = undefined;
    this.forget();
  }
  /** Closes the tab: his place is kept for a minute. */
  quit() {
    this.drop();
    this.forget();
    this.token = undefined;
  }
  /** Loads the page again and comes back to his place. */
  reload() {
    if (this.state !== "in" || !this.map || this.moving) return;
    this.drop();
    this.report.phase = undefined;
    void this.enter(this.map);
  }
  cut(ms: number) {
    this.excusedUntil = Date.now() + ms + 8_000;
    this.line.cut(ms);
  }
  stall(ms: number) {
    this.excusedUntil = Date.now() + ms + 8_000;
    this.line.stall(ms);
  }

  /** One frame of his page: snapshots shown, his inputs sent, his own soldier walked on. */
  frame(now: number) {
    const { client, game, report, side } = this;
    report.state = this.state;
    report.cutOff = this.lostAt > 0;
    if (!client || !game || this.moving) return;
    if (this.lostAt && Date.now() - this.lostAt > 60_000) {
      this.problem("never got back in");
      this.lostAt = 0;
    }
    if (!this.lastFrame) this.lastFrame = now;
    this.accumulator = Math.min(250, this.accumulator + now - this.lastFrame);
    this.lastFrame = now;
    this.frames++;
    const stepMs = (1000 * client.stepTicks) / side.coopTickRate;
    while (this.accumulator >= stepMs) {
      this.accumulator -= stepMs;
      if (game.phase === "ended" || !game.localPlayer) continue;
      client.input({ ...this.command(game), firstPerson: true }, undefined, game.localPlayer);
    }
    client.alpha(now);
    // Drawn at a third of the rate he plays at: 32 of them share one machine.
    if (this.frames % 3 === 0 && game.localPlayer)
      client.predict(game, game.localPlayer.yaw, game.localPlayer.pitch, true, this.accumulator / stepMs, now);
    report.latencyMs = client.connection(now).latencyMs;
  }

  /** Straight for the nearest flag to take, round what is in the way, shooting at whoever he sees. */
  private command(g: Game) {
    const { side } = this,
      p = g.localPlayer,
      c = { ...side.idle(), yaw: p.yaw, pitch: p.pitch };
    if (p.hp <= 0 || p.downed || g.standingTo) {
      if (p.hp <= 0) this.pilot = side.fresh();
      return c;
    }
    const open = g.sectors.map((s, i) => ({ s, i })).filter(({ s, i }) => side.objectiveOpen(g, i) && s.owner !== p.team);
    const far = ({ s }: (typeof open)[number]) => Math.hypot(s.x - p.x, s.z - p.z);
    // A defender whose side holds every flag walks to and fro before the nearest of them.
    const held = g.sectors.map((s, i) => ({ s: { ...s, z: s.z + ((g.tick / 300 + this.id) % 2 < 1 ? 12 : -12) }, i }));
    const flag = (open.length ? open : held).sort((a, b) => far(a) - far(b))[0];
    if (flag) {
      // A route of one leg, always fresh: 32 copies of the bots' route map would not fit in the machine.
      Object.assign(this.pilot, { path: [flag.s], plannedAt: g.tick, plannedFor: `flag${flag.i}` });
      side.moveTo(g, p, this.pilot, c, flag.s, `flag${flag.i}`, 2);
    }
    side.engage(g, p, this.pilot, c, side.standInRules.sightMetres);
    // Nobody holds a mouse still for a minute and a half, which is how long the room waits before it puts
    // him out. A slower sway than this doesn't count as moving it (activeInput in src/coop/room.ts).
    c.yaw += Math.sin(g.tick / 3 + this.id) * 0.012;
    const length = Math.hypot(c.x, c.z);
    if (length > 1) {
      c.x /= length;
      c.z /= length;
    }
    return c;
  }
}
