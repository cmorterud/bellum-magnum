// Simulated online co-op match: the CPU side of a real co-op round, headless.
//
// One CoopRoom plays the Worker (same 60 Hz timer, at most 4 catch-up ticks,
// the same per-seat snapshot strings), and up to four real CoopClients play
// the pages, each over its own lagged, jittery, in-order link. The players'
// hands are bot brains: each page's input is botCommand for its soldier,
// worked out off the clock so it costs nobody anything.
//
// Time is simulated, CPU is not. Every step, publish, input and page frame is
// timed for real (hrtime), and the server's time also moves the simulated
// clock: a 40 ms tick holds back that tick's snapshot (and any input waiting
// behind it) by 40 ms, exactly as one Durable Object would. So the latency
// the pages measure includes the room's own CPU on this machine. There is no
// renderer and no GPU: page numbers are the network side of a frame only
// (snapshot parse, copies, apply, playout, prediction), not drawing.
//
//   node tools/coop-sim.mjs --maps spring-offensive [--seconds 120] [--rtt 40,90,140,220]
//   (builds this file and tools/coop-sim-side.ts; see that file for why two)
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PerformanceObserver } from "node:perf_hooks";
import { deflateRawSync } from "node:zlib";

type Side = typeof import("./coop-sim-side");
type Seat = 0 | 1 | 2 | 3;

const args = process.argv.slice(2);
const flag = (name: string, fallback?: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const sideUrl = flag("side")!;
const mapId = flag("map", "fort-vaux")!;
const seconds = flag("seconds") ? Number(flag("seconds")) : undefined;
const out = flag("out", "playtest-artifacts/coop-sim")!;
// Each player's round trip in ms; the link adds jitter on top.
const rtts = flag("rtt", "40,90,140,220")!.split(",").map(Number);
const players = Math.min(4, Number(flag("players", String(rtts.length))));
const fps = Number(flag("fps", "60"));
const seed = Number(flag("seed", "1"));
const tanks = flag("tanks", "on") !== "off";
// --lead off: draw as before the late-snapshot bridge, for comparison.
const noLead = flag("lead", "on") === "off";

// Wall-clock CPU time, untouched by the simulated performance.now below.
const hr = () => Number(process.hrtime.bigint()) / 1e6;
let clock = 1000;
const realPerformanceNow = performance.now.bind(performance);
performance.now = () => clock;
// Pages arm watchdog timers; the simulated clock never waits on them.
// Nightly runs see 0-3 a minute at 40 ms; a broken page sees hundreds.
const maxPullsPerMinute = 30;
const timers = { setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout };

let random = seed >>> 0;
const rand = () => {
  random = (random + 0x6d2b79f5) >>> 0;
  let t = random;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// ---- the event queue (a binary heap on time, then order of scheduling) ----
type Event = { at: number; n: number; run: () => void };
const heap: Event[] = [];
let scheduled = 0;
const before = (a: Event, b: Event) => a.at < b.at || (a.at === b.at && a.n < b.n);
function schedule(at: number, run: () => void) {
  const e = { at, n: scheduled++, run };
  heap.push(e);
  for (let i = heap.length - 1; i > 0; ) {
    const parent = (i - 1) >> 1;
    if (!before(heap[i], heap[parent])) break;
    [heap[i], heap[parent]] = [heap[parent], heap[i]];
    i = parent;
  }
}
function next() {
  const top = heap[0],
    last = heap.pop()!;
  if (heap.length) {
    heap[0] = last;
    for (let i = 0; ; ) {
      const l = 2 * i + 1,
        r = l + 1;
      let m = i;
      if (l < heap.length && before(heap[l], heap[m])) m = l;
      if (r < heap.length && before(heap[r], heap[m])) m = r;
      if (m === i) break;
      [heap[i], heap[m]] = [heap[m], heap[i]];
      i = m;
    }
  }
  return top;
}

// ---- one network link: each-way delay, jitter, in order (TCP) ----
class Link {
  private last = 0;
  constructor(readonly oneWayMs: number) {}
  // Mostly a few ms of jitter, now and then a spike, as home connections do.
  arrival(now: number) {
    const jitter = -Math.log(1 - rand()) * this.oneWayMs * 0.08 + (rand() < 0.01 ? rand() * 120 : 0);
    return (this.last = Math.max(this.last, now + this.oneWayMs + jitter));
  }
}

// ---- the page's socket ----
class SimSocket {
  static OPEN = 1;
  static last?: SimSocket;
  readyState = 1;
  bufferedAmount = 0;
  onSend?: (text: string) => void;
  private listeners = new Map<string, ((event: { data?: string }) => void)[]>();
  constructor() {
    SimSocket.last = this;
  }
  addEventListener(type: string, listener: (event: { data?: string }) => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }
  emit(type: string, data?: string) {
    for (const listener of this.listeners.get(type) ?? []) listener({ data });
  }
  send(text: string) {
    this.onSend?.(text);
  }
  close() {
    this.readyState = 3;
  }
}

// ---- measurements ----
class Samples {
  values: number[] = [];
  add(v: number) {
    this.values.push(v);
  }
  summary(digits = 2) {
    const v = [...this.values].sort((a, b) => a - b),
      n = v.length;
    const at = (p: number) => (n ? v[Math.min(n - 1, Math.ceil(n * p) - 1)] : 0);
    const round = (x: number) => Number(x.toFixed(digits));
    return {
      count: n,
      mean: round(n ? v.reduce((a, b) => a + b, 0) / n : 0),
      p50: round(at(0.5)),
      p95: round(at(0.95)),
      p99: round(at(0.99)),
      max: round(n ? v[n - 1] : 0),
    };
  }
  over(limit: number) {
    return this.values.filter((v) => v > limit).length;
  }
}

const importSide = (name: string) => import(`${sideUrl}?${name}`) as Promise<Side>;
const server = await importSide("server");
const {
  CoopRoom,
  coopSetup,
  coopSeats,
  coopTickRate,
  encodeState,
  wireEvents,
  withSoldiers,
  allCopies,
  readClientMessage,
  battlePerformance,
} = server;
if (!server.coopMapIds.includes(mapId as never)) throw Error(`Unknown co-op map ${mapId}; one of ${server.coopMapIds.join(", ")}`);
const setup = coopSetup(mapId as Parameters<typeof coopSetup>[0], tanks, false);
const serverMap = await server.loadCoopMap(setup.map);
const kits = coopSeats.map((seat) => (seat < players ? ("rifleman" as const) : null));
// A real round: the match intro's stand-to, then the map's full length,
// unless --seconds asks for a short test round (as the Worker's test rooms do).
const standTo = seconds === undefined ? server.standToSeconds(serverMap) * coopTickRate : 0;
const room = new CoopRoom(kits, seconds, setup, serverMap, standTo, args.includes("--30hz") ? 1 : server.coopStepTicks);
const stepRate = coopTickRate / room.stepTicks,
  tickMs = 1000 / stepRate;

// The room's own CPU breakdown, timed on the real clock.
(battlePerformance as unknown as { clock: () => number }).clock = realPerformanceNow;
battlePerformance.reset();

// ---- pages ----
type Page = {
  seat: Seat;
  side: Side;
  client: InstanceType<Side["CoopClient"]>;
  game: InstanceType<Side["Game"]>;
  socket: SimSocket;
  up: Link;
  down: Link;
  first: boolean;
  // The soldiers this page holds, as the Worker keeps them per socket (src/coop/soldier-relay.ts).
  relay: { sent: Map<number, number> };
  // Snapshots that carried this page any soldiers at all (see the checks at the end).
  soldierSnapshots: number;
  ping?: number;
  receiveMs: Samples;
  applyMs: Samples;
  frameMs: Samples;
  inputMs: Samples;
  latency: Samples;
  jitter: Samples;
  buffer: Samples;
  sampledAt: number;
  silentMax: number;
  resyncs: number;
  shown: number;
  inputs: number;
  motion: Motion;
};

// ---- the player's own soldier as the screen draws it ----
// What src/rendering.ts does with the local soldier each frame: the
// predicted copy when the page walks it, otherwise the server's copy drawn
// between the last two snapshots, with the hand-over between the two eased
// out (easeLocalHandover). Watching that point frame by frame shows what a
// player feels as rubber banding: the soldier pulled back against the way
// they are walking, or thrown forward faster than a soldier can run.
type V3 = { x: number; y: number; z: number };
const step = (a: V3, b: V3) => Math.hypot(a.x - b.x, a.z - b.z);
class Motion {
  previous?: V3;
  current?: V3;
  private last?: V3;
  private source?: string;
  private offset = { x: 0, y: 0, z: 0 };
  frames = 0;
  handovers: Record<string, number> = {};
  pulls: { cm: number; cause: string }[] = [];
  surges: { cm: number; cause: string }[] = [];
  corrections = new Samples();
  snaps = 0;
  misses = 0;
  // Other soldiers as the renderer draws them, to catch jumps in their motion.
  private others?: { previous: V3[]; current: V3[] };
  private drawnOthers?: V3[];
  remoteJumps = new Samples();
  remoteSnapshot(players: readonly (V3 & { hp: number })[]) {
    const now = players.map((p) => ({ x: p.x, y: p.y, z: p.z }));
    this.others = { previous: this.others?.current ?? now, current: now };
  }
  remoteFrame(alpha: number, lead: number, dt: number, alive: (i: number) => boolean, self: number) {
    if (!this.others) return;
    const { previous, current } = this.others;
    const drawn = current.map((c, i) => {
      const p = previous[i] ?? c,
        a = alpha + lead;
      return Math.hypot(c.x - p.x, c.z - p.z) > 2 ? c : { x: p.x + (c.x - p.x) * a, y: c.y, z: p.z + (c.z - p.z) * a };
    });
    if (this.drawnOthers)
      for (let i = 0; i < drawn.length; i++) {
        if (i === self || !alive(i) || !this.drawnOthers[i]) continue;
        const step = Math.hypot(drawn[i].x - this.drawnOthers[i].x, drawn[i].z - this.drawnOthers[i].z);
        // Faster than a sprint by a margin, short of a respawn: a visible jump.
        const extra = step - 7 * 1.25 * dt;
        if (extra > 0.03 && step < 2) this.remoteJumps.add(extra * 100);
      }
    this.drawnOthers = drawn;
  }
  heldTicks = 0;
  owedCaught = 0;
  // Snapshot arrived: the renderer's previous copy moves up (renderer.remember).
  snapshot(at: V3 & { vx: number; vz: number }) {
    this.previous = this.current ?? at;
    this.current = { x: at.x, y: at.y, z: at.z };
    // Drawn between two snapshots a step apart: that gap's own pace.
    this.velocity = { vx: (this.current.x - this.previous.x) * stepRate, vz: (this.current.z - this.previous.z) * stepRate };
  }
  frame(
    predicted: { x: number; y: number; z: number; vx: number; vz: number; mantle?: unknown } | undefined,
    alpha: number,
    dt: number,
    dead: boolean,
    correction: V3,
  ) {
    if (!this.current || !this.previous) return;
    const p = predicted ?? this.current,
      prev = this.previous;
    const blend = predicted ? 1 : alpha;
    // As src/rendering.ts: the predicted soldier is measured from where it was last drawn.
    const teleported =
      predicted && this.source ? Math.hypot(this.last!.x - p.x, this.last!.z - p.z) > 2 : Math.hypot(prev.x - p.x, prev.z - p.z) > 2;
    const at = teleported
      ? { x: p.x, y: p.y, z: p.z }
      : { x: prev.x + (p.x - prev.x) * blend, y: prev.y + (p.y - prev.y) * blend, z: prev.z + (p.z - prev.z) * blend };
    const source = predicted ? "predicted" : "server";
    const v = predicted ?? this.velocity,
      speed = Math.hypot(v.vx, v.vz);
    // Against the way the soldier is going: pulled back. Otherwise thrown on.
    const record = (cause: string, g: { x: number; z: number }) => {
      const cm = Math.hypot(g.x, g.z) * 100;
      if (cm < 5) return;
      const back = speed > 0.5 && g.x * v.vx + g.z * v.vz < -0.5 * Math.hypot(g.x, g.z) * speed;
      (back ? this.pulls : this.surges).push({ cm: Math.round(cm), cause });
    };
    // The page's own eased correction: the gap it starts from (client.ts predict).
    if (Math.hypot(correction.x, correction.z) > 0.01) {
      this.corrections.add(Math.hypot(correction.x, correction.z) * 100);
      record("correction", { x: -correction.x, z: -correction.z });
    }
    const o = this.offset;
    if (this.source && !dead && teleported && Math.hypot(at.x - this.last!.x, at.z - this.last!.z) < 5) {
      // The renderer's 2 m teleport test against the last snapshot, tripped
      // by a prediction far enough ahead: drawn at once, nothing eased.
      record(predicted ? "far-ahead-reset" : "teleport", { x: at.x - this.last!.x, z: at.z - this.last!.z });
      this.snaps++;
    }
    if (teleported || dead || !this.source) o.x = o.y = o.z = 0;
    else if (source !== this.source) {
      const key = `${this.source}->${source}`;
      this.handovers[key] = (this.handovers[key] ?? 0) + 1;
      const g = { x: this.last!.x - at.x, y: this.last!.y - at.y, z: this.last!.z - at.z };
      record(key, { x: -g.x, z: -g.z });
      if (Math.hypot(g.x, g.y, g.z) < 1.5) Object.assign(o, g);
      else {
        o.x = o.y = o.z = 0;
        this.snaps++;
      }
    } else {
      const keep = Math.exp(-14 * dt);
      o.x *= keep;
      o.y *= keep;
      o.z *= keep;
    }
    this.source = source;
    this.last = { x: at.x + o.x, y: at.y + o.y, z: at.z + o.z };
    if (!dead) this.frames++;
  }
  velocity = { vx: 0, vz: 0 };
  // The playout clock: frames where the drawn world stood still or leapt.
  private viewTick?: number;
  freezes = 0;
  leaps = 0;
  freezeRuns = new Samples();
  private run = 0;
  playout(tick: number | undefined, dt: number) {
    if (tick === undefined) return;
    if (this.viewTick !== undefined) {
      const d = tick - this.viewTick,
        want = dt * 30;
      if (d <= want * 0.02) {
        this.freezes++;
        this.run++;
      } else {
        if (this.run > 1) this.freezeRuns.add(this.run * dt * 1000);
        this.run = 0;
      }
      if (d > want * 2) this.leaps++;
    }
    this.viewTick = tick;
  }
  summary(seconds: number) {
    const tally = (list: { cm: number; cause: string }[], min: number) => {
      const big = list.filter((e) => e.cm >= min),
        by: Record<string, { count: number; maxCm: number }> = {};
      for (const e of big) {
        const b = (by[e.cause] ??= { count: 0, maxCm: 0 });
        b.count++;
        b.maxCm = Math.max(b.maxCm, e.cm);
      }
      return {
        count: big.length,
        perMinute: Number(((big.length / Math.max(1, seconds)) * 60).toFixed(2)),
        cm: new Samples(),
        byCause: Object.fromEntries(Object.entries(by).sort((a, b) => b[1].count - a[1].count)),
      };
    };
    const pulls = tally(this.pulls, 5),
      surges = tally(this.surges, 5);
    for (const e of this.pulls) pulls.cm.add(e.cm);
    for (const e of this.surges) surges.cm.add(e.cm);
    return {
      frames: this.frames,
      pulledBack: { ...pulls, cm: pulls.cm.summary(0) },
      thrownOn: { ...surges, cm: surges.cm.summary(0) },
      playout: {
        freezeFrames: this.freezes,
        freezesPerMinute: Number(((this.freezeRuns.values.length / Math.max(1, seconds)) * 60).toFixed(1)),
        freezeMs: this.freezeRuns.summary(0),
        leapFrames: this.leaps,
      },
      correctionsCm: this.corrections.summary(1),
      handovers: this.handovers,
      heldTicks: this.heldTicks,
      snaps: this.snaps,
      predictionMisses: this.misses,
      remoteJumpsCm: this.remoteJumps.summary(1),
    };
  }
}
const pages: Page[] = [];
for (let seat = 0 as Seat; seat < players; seat = (seat + 1) as Seat) {
  const side = await importSide(`page${seat}`);
  const map = await side.loadCoopMap(setup.map);
  const game = new side.Game(new side.WorldCollision(map), true, room.game.duration, 12345, undefined, {
    map,
    humanPlayerIds: [...coopSeats.slice(0, players)],
    teamSize: room.game.teamSize,
    tanks: setup.tanks,
    rain: setup.rain,
    humanTeam: setup.side,
  });
  game.localPlayerId = seat;
  (globalThis as { WebSocket?: unknown }).WebSocket = SimSocket;
  const rtt = rtts[seat] ?? rtts[rtts.length - 1];
  const page = {
    seat,
    side,
    game,
    up: new Link(rtt / 2),
    down: new Link(rtt / 2),
    first: true,
    relay: { sent: new Map() },
    soldierSnapshots: 0,
    receiveMs: new Samples(),
    applyMs: new Samples(),
    frameMs: new Samples(),
    inputMs: new Samples(),
    latency: new Samples(),
    jitter: new Samples(),
    buffer: new Samples(),
    sampledAt: 0,
    silentMax: 0,
    resyncs: 0,
    shown: 0,
    inputs: 0,
    motion: new Motion(),
  } as Omit<Page, "client" | "socket"> as Page;
  page.client = new side.CoopClient(
    new URL(`wss://sim.test/coop/sim-${seat}`),
    "rifleman",
    {
      waiting() {},
      rematch() {},
      reconnecting() {},
      error(message: string) {
        throw new Error(`Page ${seat}: ${message}`);
      },
      state({ state, local, events, history, ack }) {
        const start = hr();
        side.applyCoopSnapshot(game, state, local);
        {
          // Where this page's walk had the soldier after the input the server
          // now says it took last, against where the server put it.
          const me = game.localPlayer,
            want = clientWalk[seat].get(ack);
          if (want && me.hp > 0) {
            const err = Math.hypot(me.x - want.x, me.z - want.z);
            if (err > 0.05) page.motion.misses++;
            if (err > 0.05 && mismatches[seat].length < 20) {
              const prevAck = lastAck[seat];
              mismatches[seat].push({
                ack,
                prevAck,
                cm: Math.round(err * 100),
                predicted: { x: +want.x.toFixed(2), z: +want.z.toFixed(2) },
                server: {
                  x: +me.x.toFixed(2),
                  z: +me.z.toFixed(2),
                  crouched: me.crouched,
                  prone: me.prone,
                  mantle: !!me.mantle,
                  hop: !!me.hop,
                  fall: !!me.fall,
                },
              });
            }
          }
          lastAck[seat] = ack;
        }
        page.motion.snapshot(game.localPlayer);
        page.motion.remoteSnapshot(game.players);
        const changes = events.flatMap((e) => (e.type === "destruction" ? [e.change] : []));
        if (!side.applyCoopDestruction(game, history ? [...history, ...changes] : changes) || game.map.destruction!.revision < state.world)
          page.resyncs++;
        game.events = events;
        page.applyMs.add(hr() - start);
        page.shown++;
      },
    },
    map,
    setup,
  );
  page.socket = SimSocket.last!;
  page.socket.onSend = (text) => {
    const at = page.up.arrival(clock);
    schedule(at, () => serverInput(page, text));
  };
  page.socket.emit("message", JSON.stringify({ type: "waiting", seat, token: `sim-${seat}`, ack: 0 }));
  pages.push(page);
}
globalThis.setTimeout = (() => 0) as unknown as typeof setTimeout;
globalThis.clearTimeout = (() => {}) as typeof clearTimeout;

// Each page's walked soldier by the last input in the walk (prediction misses).
const clientWalk = [0, 1, 2, 3].map(() => new Map<number, { x: number; z: number; crouched: boolean; prone: boolean }>());
const mismatches: unknown[][] = [[], [], [], []];
const lastAck = [0, 0, 0, 0];
const rejected = [0, 0, 0, 0];
// ---- the server: one thread, busy while it works ----
let busyUntil = 0,
  startedAt = clock;
const stepMs = new Samples(),
  publishMs = new Samples(),
  inputMs = new Samples(),
  timerMs = new Samples();
const bodyBytes = new Samples(),
  seatBytes = new Samples(),
  deflatedBytes = new Samples(),
  events = new Samples();
let historyBytes = 0,
  caughtUp = 0,
  owedMax = 0,
  serverCpu = 0,
  publishes = 0;
const slowTicks: { tick: number; ms: number; at: number }[] = [];

function serverInput(page: Page, text: string) {
  const start = Math.max(clock, busyUntil);
  clock = start;
  const t0 = hr();
  const input = readClientMessage(text);
  if (!input) rejected[page.seat]++;
  if (input?.type === "input") {
    if (input.ping !== undefined) page.ping = input.ping;
    if (room.game.phase === "playing" && input.round === 1) room.input(page.seat, input, clock);
  }
  const ms = hr() - t0;
  inputMs.add(ms);
  busyUntil = start + ms;
}

function publish(sentAt: number) {
  const t0 = hr();
  const { snapshot, wire } = room.publish();
  const evs = room.takeEvents();
  const pings = coopSeats.map((seat) => pages[seat]?.ping ?? null);
  const connected = coopSeats.map((seat) => seat < players);
  // Each page gets its own soldiers, near ones every snapshot (as the Worker sends them).
  const state = encodeState(wire);
  const rest =
    ',"events":' + JSON.stringify(wireEvents(evs)) + ',"connected":' + JSON.stringify(connected) + ',"pings":' + JSON.stringify(pings);
  let bodyLength = 0;
  const messages = pages.map((page) => {
    let history = "";
    if (page.first) {
      history = ',"history":' + room.historyJson() + ',"copies":' + encodeState(allCopies(snapshot!));
      page.first = false;
      historyBytes += history.length;
      room.holdsAll(page.relay);
    }
    const soldiers = room.soldiersFor(page.seat, page.relay);
    if (soldiers) page.soldierSnapshots++;
    const body = '{"type":"state","round":1,"state":' + withSoldiers(state, soldiers) + rest;
    bodyLength = Math.max(bodyLength, body.length);
    return body + history + ',"local":' + room.localFor(page.seat, page.relay) + ',"ack":' + room.ack(page.seat) + "}";
  });
  const ms = hr() - t0;
  publishMs.add(ms);
  bodyBytes.add(bodyLength);
  events.add(evs.length);
  for (const m of messages) seatBytes.add(m.length);
  // permessage-deflate on the real socket; one message a second is enough
  // to follow the compressed size (each compressed alone: an upper bound).
  if (publishes++ % stepRate === 0) deflatedBytes.add(deflateRawSync(messages[messages.length - 1]).length);
  pages.forEach((page, i) => {
    const at = page.down.arrival(sentAt + ms);
    schedule(at, () => {
      clock = at;
      const r0 = hr();
      page.socket.emit("message", messages[i]);
      page.receiveMs.add(hr() - r0);
    });
  });
  return ms;
}

// The Worker's setInterval: steps owed since the round began, at most four ticks a call.
function serverTimer(due: number) {
  const start = Math.max(due, busyUntil);
  clock = start;
  const t0 = hr();
  let work = 0;
  const owed = Math.floor(((start - startedAt) * stepRate) / 1000) - room.game.tick / room.stepTicks;
  let steps = Math.max(0, Math.min(4 / room.stepTicks, owed));
  // As the Worker: a burst ends on a whole tick.
  if (steps > 1 && !Number.isInteger(room.game.tick + steps * room.stepTicks)) steps--;
  if (steps > 1) caughtUp++;
  owedMax = Math.max(owedMax, owed - steps);
  for (let i = 0; i < steps && room.game.phase !== "ended"; i++) {
    clock = start + work;
    battlePerformance.enabled = true;
    const s0 = hr();
    room.step(clock);
    const ms = hr() - s0;
    for (const page of pages) if (room.game.walkHeld.has(page.seat)) page.motion.heldTicks++;
    serverCpu += ms;
    // Each step is a "frame" lasting exactly its own CPU time, so the slow
    // frames list holds the slow ticks with the stages that filled them.
    battlePerformance.frame(serverCpu, room.game.tick, false);
    battlePerformance.enabled = false;
    stepMs.add(ms);
    if (ms > tickMs) slowTicks.push({ tick: room.game.tick, ms: Number(ms.toFixed(1)), at: Number(s0.toFixed(3)) });
    work += ms;
    if (i === steps - 1 || (room.game.phase as string) === "ended") work += publish(start + work);
  }
  timerMs.add(hr() - t0);
  busyUntil = start + work;
  if (room.game.phase !== "ended") {
    // setInterval keeps its rhythm; a call it missed while busy runs once, late.
    const nextDue = due + tickMs;
    schedule(Math.max(nextDue, busyUntil), () => serverTimer(nextDue));
  }
}

// ---- each page: frames at --fps, an input every simulation step ----
const pilots = new Map<Seat, ReturnType<Side["botCommand"]>>();
function frame(page: Page, at: number, accumulator: number) {
  clock = at;
  const { client, game, seat } = page;
  accumulator += 1000 / fps;
  let t0 = hr();
  while (accumulator >= tickMs) {
    accumulator -= tickMs;
    // The player's hands: a bot brain on the server's copy of their soldier,
    // worked out off the clock. A stand-in for a person, so it costs nothing.
    const soldier = room.game.players[seat];
    const pause = hr();
    let command = soldier.hp > 0 ? server.botCommand(room.game, soldier) : server.idle();
    // The match intro holds a player's soldier still (src/app/frame.ts stepSimulation); he may only look about.
    if (room.game.standingTo) command = { ...server.idle(), yaw: command.yaw, pitch: command.pitch };
    // A person's keys give a move of length 1 at most (src/app/input.ts command());
    // a bot's can be longer, which the room's input check refuses.
    const length = Math.hypot(command.x, command.z);
    if (length > 1) {
      command.x /= length;
      command.z /= length;
    }
    pilots.set(seat, command);
    t0 += hr() - pause;
    const i0 = hr();
    client.input({ ...command, firstPerson: true }, undefined, game.localPlayer);
    page.inputMs.add(hr() - i0);
    page.inputs++;
  }
  const alpha = client.alpha(clock);
  const command = pilots.get(seat);
  const internals = client as unknown as { correction: V3 };
  const c0 = { ...internals.correction };
  const predicted = client.predict(game, command?.yaw ?? 0, command?.pitch ?? 0, true, accumulator / tickMs, clock);
  {
    const pr = (client as unknown as { predicted?: unknown }).predicted as
      | { soldier: { x: number; z: number; crouched: boolean; prone: boolean }; sequence: number }
      | undefined;
    if (pr) {
      clientWalk[seat].set(pr.sequence, { x: pr.soldier.x, z: pr.soldier.z, crouched: pr.soldier.crouched, prone: pr.soldier.prone });
      if (clientWalk[seat].size > 600) clientWalk[seat].delete(clientWalk[seat].keys().next().value!);
    }
  }
  page.frameMs.add(hr() - t0);
  // A new correction is what the eased offset gained beyond its fade.
  const keep = Math.exp((-10 * (1000 / fps)) / 1000),
    c1 = internals.correction;
  const added = { x: c1.x - c0.x * keep, y: 0, z: c1.z - c0.z * keep };
  // The world as drawn: the shown tick, plus the lead other soldiers are carried on by past a late snapshot.
  const view = (client as unknown as { viewTick?: number }).viewTick;
  page.motion.remoteFrame(alpha, noLead ? 0 : (client.lead ?? 0), 1 / fps, (i) => game.players[i]?.hp > 0, seat);
  page.motion.playout(
    room.game.phase === "playing" && view !== undefined ? view + (noLead ? 0 : (client.lead ?? 0)) * client.span : undefined,
    1 / fps,
  );
  page.motion.frame(predicted, alpha, 1 / fps, game.localPlayer.hp <= 0, added);
  const c = client.connection(clock);
  page.silentMax = Math.max(page.silentMax, Number.isFinite(c.silentMs) ? c.silentMs : 0);
  if (clock - page.sampledAt >= 1000 && room.game.phase === "playing") {
    page.sampledAt = clock;
    if (c.latencyMs !== undefined) page.latency.add(c.latencyMs);
    page.jitter.add(c.jitterMs);
    page.buffer.add(c.bufferMs);
  }
  if (room.game.phase !== "ended") schedule(at + 1000 / fps, () => frame(page, at + 1000 / fps, accumulator));
}

// Garbage collection pauses stop every participant at once here (one heap),
// so a slow tick that is really a pause should be told apart from game work.
const gcPauses: { at: number; ms: number; kind: number }[] = [];
const timelineToHr = hr() - realPerformanceNow();
const gcObserver = new PerformanceObserver((list) => {
  for (const e of list.getEntries())
    gcPauses.push({ at: e.startTime + timelineToHr, ms: e.duration, kind: (e as { detail?: { kind?: number } }).detail?.kind ?? 0 });
});
gcObserver.observe({ entryTypes: ["gc"] });
let heapPeak = 0;

// ---- run ----
const wallStart = hr();
publish(clock);
schedule(clock + tickMs, () => serverTimer(startedAt + tickMs));
pages.forEach((page, i) => schedule(clock + i * 3.1, () => frame(page, clock + i * 3.1, 0)));
let lastReport = 0;
while (heap.length) {
  const e = next();
  clock = Math.max(clock, e.at);
  e.run();
  if (scheduled % 5000 === 0) heapPeak = Math.max(heapPeak, process.memoryUsage().heapUsed);
  if (hr() - lastReport > 10_000) {
    lastReport = hr();
    console.error(`${mapId}: tick ${room.game.tick} / ${room.game.duration}, ${((hr() - wallStart) / 1000).toFixed(0)} s`);
  }
}
const wallSeconds = (hr() - wallStart) / 1000;
await new Promise((resolve) => timers.setTimeout(resolve, 50));
gcObserver.disconnect();
globalThis.setTimeout = timers.setTimeout;
globalThis.clearTimeout = timers.clearTimeout;

// ---- results ----
const perf = battlePerformance.summary();
const stages = Object.entries(perf.stages as Record<string, { totalMs: number; count: number; maxMs: number; p99Ms: number }>)
  .sort((a, b) => b[1].totalMs - a[1].totalMs)
  .slice(0, 12)
  .map(([name, s]) => ({
    name,
    totalMs: Math.round(s.totalMs),
    share: Number((s.totalMs / Math.max(1, serverCpu)).toFixed(3)),
    maxMs: Number(s.maxMs.toFixed(1)),
    p99Ms: s.p99Ms,
  }));
const ticks = stepMs.values.length,
  simulatedSeconds = ticks / stepRate;
const counts = room.seats.map((seat) => room.inputCounts(seat));
const result = {
  version: 1,
  map: mapId,
  setup,
  teamSize: room.game.teamSize,
  players,
  rtts: rtts.slice(0, players),
  seconds: Number(simulatedSeconds.toFixed(1)),
  standToSeconds: standTo / coopTickRate,
  phase: room.game.phase,
  winner: room.game.winner,
  scores: room.game.scores,
  wallSeconds: Number(wallSeconds.toFixed(1)),
  node: process.version,
  server: {
    tickMs: stepMs.summary(),
    ticksOverBudget: stepMs.over(tickMs),
    ticksOver50: stepMs.over(50),
    publishMs: publishMs.summary(),
    inputMs: inputMs.summary(3),
    // Share of one core the room needs to keep up, from step + publish time.
    load: Number(
      (
        (stepMs.values.reduce((a, b) => a + b, 0) + publishMs.values.reduce((a, b) => a + b, 0)) /
        1000 /
        Math.max(1, simulatedSeconds)
      ).toFixed(3),
    ),
    timerCallsCatchingUp: caughtUp,
    ticksOwedMax: owedMax,
    snapshotBytes: bodyBytes.summary(0),
    seatMessageBytes: seatBytes.summary(0),
    deflatedBytes: deflatedBytes.summary(0),
    eventsPerSnapshot: events.summary(1),
    historyBytes,
    destructionChanges: room.history.length,
    stages,
    // A slow tick's share spent in garbage collection (all of this process's heap).
    gc: {
      pauses: gcPauses.length,
      totalMs: Math.round(gcPauses.reduce((n, p) => n + p.ms, 0)),
      maxMs: Number(Math.max(0, ...gcPauses.map((p) => p.ms)).toFixed(1)),
      heapPeakMB: Math.round(heapPeak / 2 ** 20),
    },
    slowTicks: slowTicks
      .map((t) => ({
        ...t,
        gcMs: Number(
          gcPauses
            .filter((p) => p.at < t.at + t.ms && p.at + p.ms > t.at)
            .reduce((n, p) => n + p.ms, 0)
            .toFixed(1),
        ),
      }))
      .sort((a, b) => b.ms - a.ms)
      .slice(0, 20),
    slowTickPhases: (perf.slowFrames as { tick: number; frameMs: number; phases: Record<string, number> }[]).slice(0, 8).map((f) => ({
      tick: f.tick,
      ms: Number(f.frameMs.toFixed(1)),
      phases: Object.fromEntries(
        Object.entries(f.phases)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 5)
          .map(([k, v]) => [k, Number(v.toFixed(1))]),
      ),
    })),
  },
  pages: pages.map((page) => ({
    seat: page.seat,
    rttMs: page.up.oneWayMs * 2,
    latencyMs: page.latency.summary(0),
    jitterMs: page.jitter.summary(0),
    bufferMs: page.buffer.summary(0),
    silentMaxMs: Math.round(page.silentMax),
    receiveMs: page.receiveMs.summary(3),
    applyMs: page.applyMs.summary(3),
    frameMs: page.frameMs.summary(3),
    inputMs: page.inputMs.summary(3),
    snapshotsShown: page.shown,
    inputsSent: page.inputs,
    inputsArrived: counts[page.seat].arrived,
    inputsFolded: counts[page.seat].folded,
    resyncs: page.resyncs,
    motion: page.motion.summary(simulatedSeconds),
    // The first few walks the server disagreed with, for a closer look.
    predictionMisses: mismatches[page.seat],
    inputsRefused: rejected[page.seat],
  })),
};
mkdirSync(out, { recursive: true });
writeFileSync(join(out, `${mapId}.json`), JSON.stringify(result, null, 2));
const s = result.server;
console.log(
  `${mapId}: ${result.seconds} s in ${result.wallSeconds} s · tick mean ${s.tickMs.mean} p95 ${s.tickMs.p95} p99 ${s.tickMs.p99} max ${s.tickMs.max} ms · ` +
    `${s.ticksOverBudget} over budget · load ${(s.load * 100).toFixed(0)}% · snapshot ${(s.snapshotBytes.mean / 1024).toFixed(1)} KB · ` +
    `latency ${result.pages.map((p) => p.latencyMs.p50).join("/")} ms`,
);

// The sim itself going wrong must not pass for a healthy night: pages that
// get no soldiers (the room's relay not wired in, as after #562) or a
// player on a good link pulled back all the time are the tool, or the game's
// prediction, broken. Either fails the run.
const broken: string[] = [];
for (const page of pages)
  if (page.soldierSnapshots < page.shown / 2)
    broken.push(`player ${page.seat + 1} got soldiers in ${page.soldierSnapshots} of ${page.shown} snapshots`);
const best = result.pages[0];
if (best && best.motion.pulledBack.perMinute > maxPullsPerMinute)
  broken.push(`player 1 (${best.rttMs} ms) pulled back ${best.motion.pulledBack.perMinute} times a minute`);
if (broken.length) {
  console.error(`${mapId}: the simulated match is broken: ${broken.join("; ")}`);
  process.exitCode = 1;
}
