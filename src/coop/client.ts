import type { ReportReason } from "./fair-play";
import { placeRollingStock } from "../rolling-stock";
import { replayDestruction, type DestructionChange } from "../destruction";
import type { Loadout } from "../loadouts";
import { gunAim, mountedGun, type Emplacement } from "../emplacements";
import { fieldGunSeat, layFieldGun } from "../field-guns";
import type { Game } from "../simulation";
import { mantleLook } from "../movement";
import type { Soldier } from "../sim-types";
import type { Command } from "../command";
import type { Vec } from "../engine/vec";
import type { PlayerLook } from "../player-look";
import type { StepTicks } from "../engine/tick";
import {
  applyPatch,
  coopMapRevision,
  coopProtocol,
  coopTickRate,
  reconnectMs,
  type CoopSetup,
  type Pings,
  type Presence,
  type RoundInput,
  type RoomMessage,
  type Seat,
  type Snapshot,
  ReceivedCopies,
  readChange,
  readDrop,
} from "./protocol";
import { cloneJson } from "../net/delta";
import type { MapDefinition } from "../map";
import type { Party } from "./party-id";
import { keepSeat, takeKeptSeat } from "./kept-seat";
import { FirePrediction } from "./fire-prediction";
import { MeleePrediction } from "./melee-prediction";
import { Playout, bridgeTicks } from "./playout";
import { walkStep, walkingFreely, type Movement } from "./prediction";
import type { NetProbe } from "./net-profile";
import { decodeSoldier, type LocalSoldierSnapshot, type SoldierSnapshot } from "./soldier-snapshot";
import { riderPitch } from "../sidecar";
import { lmgBrace } from "../lmg-handling";

// Half a tick's move of each machine and falling weapon, from the server's last
// whole tick, for the half tick after it.
type Pose6 = { x: number; y: number; z: number; yaw?: number; pitch?: number; roll?: number };
const poseKeys = ["x", "y", "z", "yaw", "pitch", "roll"] as const;
const halfMoves = new WeakMap<object, Pose6>();
function rememberMove(now: Pose6, last: Pose6) {
  const half: Pose6 = { x: 0, y: 0, z: 0 };
  for (const key of poseKeys) {
    if (now[key] === undefined || last[key] === undefined) continue;
    const by = now[key] - last[key];
    half[key] = (key === "yaw" || key === "roll" || key === "pitch" ? Math.atan2(Math.sin(by), Math.cos(by)) : by) / 2;
  }
  halfMoves.set(now, half);
}
function carryHalf(at: Pose6) {
  const half = halfMoves.get(at);
  if (half) for (const key of poseKeys) if (at[key] !== undefined && half[key]) at[key] += half[key];
  return half;
}
export type HeldSoldier = { id: number; x: number; y: number; z: number; yaw: number };
const poseOf = <T extends Pose6>(p: T) => ({ x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch, roll: p.roll });
/**
 * The snapshot between two whole ticks (Snapshot.stepTicks): the players,
 * rounds and grenades have moved; everything else the page still has, and
 * carries on for half a tick.
 */
function applySnapshotHalf(game: Game, snapshot: Snapshot, local: LocalSoldierSnapshot) {
  const { emplacements: _e, players, salutes: _s, rallies: _r, setup: _u, teamSize: _t, world: _w, ...state } = snapshot;
  const { tanks: _tanks, sidecars: _bikes, artillery: _artillery, weaponDrops: _drops, held, ...rest } = state;
  applyHalfTick(game, rest, players, held ?? new Set(), local);
}
/** state: what the half tick changed besides soldiers. held: the soldiers of whom only where they stand is new. */
export function applyHalfTick(
  game: Game,
  state: Pick<Snapshot, "tick" | "projectiles" | "grenades">,
  players: readonly (SoldierSnapshot | HeldSoldier)[],
  held: ReadonlySet<number>,
  local: LocalSoldierSnapshot,
) {
  Object.assign(game, state);
  if (placeRollingStock(game.map, game.tick)) game.collision.boxesMoved?.();
  const tanks = new Map<number, Pose6 | undefined>(),
    bikes = new Map<number, Pose6 | undefined>();
  for (const t of game.tanks.list) {
    t.previous = poseOf(t) as typeof t.previous;
    tanks.set(t.id, carryHalf(t));
  }
  for (const s of game.tanks.shells) {
    s.previous = { x: s.x, y: s.y, z: s.z };
    carryHalf(s);
  }
  for (const b of game.sidecars.list) {
    b.previous = poseOf(b) as typeof b.previous;
    bikes.set(b.id, carryHalf(b));
  }
  for (const shell of game.artillery.shells)
    if (!shell.held) {
      shell.x += shell.vx / (2 * coopTickRate);
      shell.y += shell.vy / (2 * coopTickRate);
      shell.z += shell.vz / (2 * coopTickRate);
    }
  for (const drop of game.weaponDrops.list) {
    if (drop.resting) continue;
    drop.previous = drop.points.map((q) => ({ ...q })) as typeof drop.previous;
    drop.points.forEach(carryHalf);
  }
  game.players = players.map((pose) => {
    const own = pose.id === game.localPlayerId,
      kept = !own && held.has(pose.id) ? game.players[pose.id] : undefined;
    // Nothing new of him but where he stands.
    if (kept) Object.assign(kept, { x: pose.x, y: pose.y, z: pose.z, yaw: pose.yaw });
    const p = kept ?? decodeSoldier(pose as SoldierSnapshot, own ? local : undefined);
    const ride = p.tank !== undefined ? tanks.get(p.tank) : p.sidecar !== undefined ? bikes.get(p.sidecar) : undefined;
    if (ride && p.hp > 0) {
      p.x += ride.x;
      p.y += ride.y;
      p.z += ride.z;
    }
    return p;
  });
}

export function applyCoopSnapshot(game: Game, snapshot: Snapshot, local: LocalSoldierSnapshot) {
  if (!Number.isInteger(snapshot.tick)) return applySnapshotHalf(game, snapshot, local);
  const {
    emplacements,
    players,
    salutes,
    rallies,
    looks: _l,
    setup,
    teamSize,
    tanks,
    sidecars,
    artillery,
    world,
    weaponDrops,
    held: _h,
    drill: _d,
    ...state
  } = snapshot;
  // Tanks, their shells and falling weapons carry where they were a tick ago
  // for a solo game's frames between ticks. Co-op frames draw between two
  // snapshots, half a tick apart or several, so they start from this page's
  // last copy. The server's previous still says how far to carry them on
  // over the half tick to come (applyHalfTick).
  const hulls = new Map(game.tanks.list.map((t) => [t.id, t]));
  const shells = new Map(game.tanks.shells.map((s) => [s.id, s]));
  const bikes = new Map(game.sidecars.list.map((b) => [b.id, b]));
  const drops = new Map(game.weaponDrops.list.map((d) => [d.id, d]));
  Object.assign(game, state);
  if (placeRollingStock(game.map, game.tick)) game.collision.boxesMoved?.();
  game.weaponDrops = {
    list: weaponDrops.list.map((wire) => {
      const drop = readDrop(wire),
        was = drops.get(drop.id);
      if (!drop.resting) drop.points.forEach((q, i) => rememberMove(q, drop.previous[i]));
      if (was && !drop.resting) drop.previous = was.points.map((q) => ({ ...q })) as typeof drop.previous;
      return drop;
    }),
    sequence: weaponDrops.sequence,
  };
  Object.assign(game.tanks, tanks);
  for (const t of game.tanks.list) {
    const was = hulls.get(t.id);
    rememberMove(t, t.previous);
    if (was) t.previous = { x: was.x, y: was.y, z: was.z, yaw: was.yaw, pitch: was.pitch, roll: was.roll };
  }
  for (const s of game.tanks.shells) {
    const was = shells.get(s.id);
    rememberMove(s, s.previous);
    if (was) s.previous = { x: was.x, y: was.y, z: was.z };
  }
  // An older room sends none.
  game.sidecars.list = sidecars?.list ?? [];
  for (const b of game.sidecars.list) {
    const was = bikes.get(b.id);
    rememberMove(b, b.previous);
    if (was) b.previous = { x: was.x, y: was.y, z: was.z, yaw: was.yaw, pitch: was.pitch, roll: was.roll };
  }
  Object.assign(game.artillery, artillery);
  // The opening shelling is the server's: its shells arrive like any others.
  delete game.artillery.opening;
  game.players = players.map((pose) => decodeSoldier(pose, pose.id === game.localPlayerId ? local : undefined));
  game.emplacements = new Map(emplacements);
}

/**
 * Replays the server's destruction changes the client's map hasn't seen, in
 * order: craters, cut wire, broken cover and fallen buildings. Returns false
 * when a change is missing, so the caller can ask for the whole history.
 */
export function applyCoopDestruction(game: Game, changes: readonly DestructionChange[]) {
  const state = game.map.destruction!;
  for (const change of changes) {
    if (change.revision <= state.revision) continue;
    if (change.revision !== state.revision + 1) return false;
    replayDestruction(game.map, change, game.tick);
    game.collision.updateWorld?.(change);
  }
  return true;
}

type WirePacket = Extract<RoomMessage, { type: "state" }>;
// A state message with the snapshot made whole again from the client's copies.
type StatePacket = Omit<WirePacket, "state" | "copies" | "local" | "connected" | "pings"> & {
  state: Snapshot;
  local: LocalSoldierSnapshot;
  connected: Presence;
  pings: Pings;
};
export type ConnectionStats = {
  /** Input sent to input confirmed, smoothed; undefined before a sample. */
  latencyMs?: number;
  /** How unevenly snapshots arrive (90th percentile lateness). */
  jitterMs: number;
  /** How far behind the newest snapshot the screen is drawn. */
  bufferMs: number;
  /** Time since the last snapshot arrived. */
  silentMs: number;
  /** This page itself stood still a moment ago (a battle being built, a long frame): snapshots waited here, not on the way. */
  pageHeld: boolean;
  /** Inputs sent that the shown snapshot had not taken: about two a tick of the way there and back. */
  waiting: number;
};
type Callbacks = {
  waiting(seat: Seat): void;
  state(packet: StatePacket, newRound: boolean): void;
  rematch(packet: Extract<RoomMessage, { type: "rematch" }>): void;
  // Mustering for the first round: who is in, their kits and readiness, the match.
  squad?(packet: Extract<RoomMessage, { type: "squad" }>): void;
  // The leader takes the squad into a public battle: this page goes there too.
  online?(packet: Extract<RoomMessage, { type: "online" }>): void;
  // A snapshot's new events as it arrives, before the playout delay shows
  // it: for feedback that belongs to the moment the server decided (a hit
  // marker), not to the world the screen is drawing.
  arrived?(events: StatePacket["events"]): void;
  reconnecting(): void;
  // The room restarted and forgot the round (a server update or reset); a
  // fresh one starts now if the player was fighting, else they wait again.
  restarted?(wasPlaying: boolean): void;
  notice?(message: string): void;
  // A vote of a public battle's players removed this player (the error follows).
  removed?(): void;
  // setup: the room fights on another battlefield or side; open that briefing to join.
  error(message: string, setup?: CoopSetup): void;
};
// Enough unconfirmed inputs to replay a ~250 ms round trip plus the playout
// delay; older ones would be confirmed before they could matter.
const maxHistoryTicks = 32;
const maxReplayTicks = 24;
// A correction this big is a teleport (a respawn, a resync), drawn at once.
const maxCorrection = 1.5;
// How fast a correction eases out, per second (about 0.1 s to fade to a third).
const correctionRate = 10;
// A page held up this long between two frames left snapshots waiting in it, and
// they count as late for as long as the playout clock remembers them (two seconds,
// and what it takes to read them all).
const heldFrameMs = 100,
  heldForMs = 2_500;
// A hidden tab draws no frames, so snapshots queued for playout are applied
// as they arrive past this many instead of piling up.
const maxQueuedTicks = 20;
const pingEveryTicks = 15;
const retryIntervalMs = 1_000;
const handshakeMs = 5_000;
// A newcomer whose first connection drops or goes unanswered keeps trying this
// long: a room just started on a freshly deployed Worker can miss the first one.
const firstJoinMs = 20_000;
// No snapshot for this long means the connection is gone.
const snapshotTimeoutMs = 5_000;
// A timer this late was held by a busy page (a long frame, a big rejoin), and
// messages may be waiting behind it, so it looks again shortly instead.
const busyMs = 500,
  recheckMs = 250,
  // A page whose every timer is late must not look again for ever: by then it
  // has had this many chances to read what was waiting.
  mostRechecks = 20;

export class CoopClient {
  seat?: Seat;
  round = 0;
  private socket?: WebSocket;
  private token?: string;
  private retryUntil?: number;
  private retryTimer?: ReturnType<typeof setTimeout>;
  private socketTimer?: ReturnType<typeof setTimeout>;
  private ready = false;
  private sequence = 0;
  private pending: RoundInput[] = [];
  private receivedAt = 0;
  private newestTick = -1;
  private lastEventId = 0;
  private queue: StatePacket[] = [];
  private readonly copies = new ReceivedCopies();
  // What each message sends only the changes of, as last known.
  private own?: LocalSoldierSnapshot;
  private connected: Presence = [];
  private pings: Pings = [];
  // The last state message's number on this connection.
  private received?: number;
  private playout = new Playout();
  /** Ticks the room steps at a time, as its snapshots say: this page sends an input for each step. */
  get stepTicks() {
    return this.playout.stepTicks;
  }
  private setStep(stepTicks: StepTicks) {
    if (stepTicks === this.stepTicks) return;
    this.playout = new Playout(stepTicks);
    this.fire.stepTicks = stepTicks;
  }
  private shownFrom = -1;
  private shownTick = -1;
  // The server tick the screen last drew remote soldiers at, sent with each
  // input so the room judges this player's shots where they aimed.
  private viewTick?: number;
  // The last frame's walked soldier, to tell a correction from a step.
  private predicted?: { soldier: Soldier; sequence: number; tick: number; shownTick: number; round: number; at: number };
  private correction = { x: 0, y: 0, z: 0 };
  // The last input the shown snapshot had taken.
  private shownAck = 0;
  private sentAt = new Map<number, number>();
  private latencyMs?: number;
  // When the last frame asked what to draw, and until when lateness may be this page's own.
  private frameAt?: number;
  private heldUntil = -Infinity;
  private ended = false;
  // In the squad's muster before the first round, on this connection.
  private mustering = false;
  private closed = false;
  /** The player's own shots, shown at the trigger (src/coop/fire-prediction.ts). */
  readonly fire = new FirePrediction();
  /** The player's own thrust or charge, shown at the key press (src/coop/melee-prediction.ts). */
  readonly melee = new MeleePrediction();
  /** The player's soldier as the last frame drew it, while walking freely. */
  drawn?: Soldier;
  /** Set while a profile records (src/coop/net-profile.ts); unset, it costs nothing. */
  probe?: NetProbe;

  // map: the battlefield setup.map names, which this page has built.
  // listed: the player chose "Open squad" (src/coop/squads.ts).
  constructor(
    private endpoint: URL,
    private kit: Loadout,
    private callbacks: Callbacks,
    private map: MapDefinition,
    private setup: CoopSetup,
    private listed = false,
    /** How this player looks to the others now (src/player-look.ts). */
    private look?: () => PlayerLook | undefined,
    /** The squad this player comes into a public battle with. */
    private party?: Party,
  ) {
    try {
      this.token = sessionStorage.getItem(this.sessionKey) ?? undefined;
    } catch {
      /* In-memory reconnect remains available. */
    }
    // Read either way, so a reloaded tab never leaves its seat for another.
    const kept = takeKeptSeat(this.sessionKey);
    this.token ??= kept;
    globalThis.addEventListener?.("pagehide", this.leaving);
    this.connect();
  }

  private readonly leaving = () => {
    if (this.token && !this.closed) keepSeat(this.sessionKey, this.token);
  };

  private get sessionKey() {
    return `sector-control.coop:${this.endpoint.href}`;
  }

  private saveToken(token?: string) {
    try {
      if (token) sessionStorage.setItem(this.sessionKey, token);
      else sessionStorage.removeItem(this.sessionKey);
    } catch {
      /* In-memory reconnect remains available. */
    }
  }

  private connect() {
    const resume = this.token;
    this.mustering = false;
    // Built before the socket opens, so the open handler only sends: the
    // room gives a new connection a bounded time to say who it is.
    const join = JSON.stringify({
      type: "join",
      version: coopProtocol,
      mapRevision: coopMapRevision(this.map),
      kit: this.kit,
      resume,
      setup: this.setup,
      look: this.look?.(),
      party: this.party,
      ...(this.listed ? { listed: true } : {}),
      ...(resume && this.round > 0 ? { playing: true } : {}),
    });
    const socket = (this.socket = new WebSocket(this.endpoint));
    const remaining = this.retryUntil === undefined ? handshakeMs : this.retryUntil - Date.now();
    this.watchHandshake(socket, Math.max(0, Math.min(handshakeMs, remaining)));
    socket.addEventListener("open", () => {
      if (socket !== this.socket || this.closed) return;
      socket.send(join);
    });
    // Whether this connection has been told how the round stands.
    let heard = false;
    socket.addEventListener("message", ({ data }) => {
      if (socket !== this.socket || this.closed) return;
      let packet: RoomMessage;
      const parseStart = this.probe ? performance.now() : 0;
      try {
        packet = JSON.parse(data);
      } catch {
        this.fail("The co-op server sent an unreadable message.");
        return;
      }
      const parseMs = this.probe ? performance.now() - parseStart : 0;
      if (!packet || typeof packet !== "object") return;
      if (packet.type === "error") {
        if (packet.removed) this.callbacks.removed?.();
        this.fail(packet.message, packet.setup);
      } else if (packet.type === "waiting") {
        // A new token for a resume: the room restarted and forgot this seat,
        // so this is a new seat (perhaps another number) and a new round 1.
        const restarted = resume !== undefined && packet.token !== resume;
        if (!resume || restarted) clearTimeout(this.socketTimer);
        this.token = packet.token;
        this.seat = packet.seat;
        this.sequence = packet.ack;
        if (restarted) {
          const wasPlaying = this.round > 0;
          this.round = 0;
          this.ended = false;
          this.retryUntil = undefined;
          this.saveToken(packet.token);
          this.probe?.mark("room restarted");
          this.callbacks.restarted?.(wasPlaying);
          if (!wasPlaying) this.callbacks.waiting(packet.seat);
        }
        if (!resume) {
          this.retryUntil = undefined;
          // Kept from the start, so a reload while the squad musters comes back to this seat.
          this.saveToken(packet.token);
          this.mustering = true;
          this.callbacks.waiting(packet.seat);
        }
      } else if (packet.type === "notice") {
        this.callbacks.notice?.(packet.message);
      } else if (packet.type === "online") {
        this.callbacks.online?.(packet);
      } else if (packet.type === "state" && this.seat !== undefined) {
        heard = true;
        this.receiveState(socket, packet, typeof data === "string" ? data.length : 0, parseMs);
      } else if (packet.type === "squad" && this.seat !== undefined && this.round === 0) {
        // Back in a held seat after a reload: the squad is still mustering.
        if (!this.mustering) {
          clearTimeout(this.socketTimer);
          this.retryUntil = undefined;
          this.mustering = true;
          this.callbacks.waiting(this.seat);
        }
        this.callbacks.squad?.(packet);
      } else if (
        packet.type === "rematch" &&
        this.seat !== undefined &&
        ((packet.round === this.round && (this.ended || !heard)) || this.round === 0)
      ) {
        // A page that rebuilt for the squad's next battlefield rejoins the
        // lobby without the last round's state (it was fought elsewhere). So
        // does one that was cut off as the round ended and came back once the
        // squad had moved on: ignoring this, it sat on the old battlefield
        // until the next battle began without it. A newcomer who arrives then
        // must hear it too, to say that he is ready.
        this.round = packet.round;
        this.ended = true;
        if (!this.ready) {
          clearTimeout(this.socketTimer);
          this.saveToken(this.token);
          this.ready = true;
          this.retryUntil = undefined;
        }
        this.callbacks.rematch(packet);
      }
    });
    socket.addEventListener("close", () => this.lost(socket));
  }

  private receiveState(socket: WebSocket, wire: WirePacket, bytes = 0, parseMs = 0) {
    if (wire.round < this.round) return;
    // Every snapshot of this connection updates the copies, in order, even one
    // too old to show. A new round's first snapshot carries every copy.
    if (wire.round > this.round) this.copies.clear();
    const { copies, n, state: wireState, ...rest } = wire;
    if (n !== undefined) {
      const gap = !copies && this.received !== undefined && n !== this.received + 1;
      this.received = n;
      if (gap) {
        this.received = undefined;
        this.resync();
        return;
      }
    }
    const state = this.copies.read(wireState, copies);
    if (!state) {
      this.resync();
      return;
    }
    const own = applyPatch(this.own, rest.local) as LocalSoldierSnapshot | undefined;
    if (!own) {
      this.resync();
      return;
    }
    this.own = own;
    this.connected = rest.connected ?? this.connected;
    this.pings = rest.pings ?? this.pings;
    // Cloned out, as the soldiers are (ReceivedCopies.read): the copy is what the next change applies to.
    const packet: StatePacket = { ...rest, state, local: cloneJson(own), connected: this.connected, pings: this.pings };
    const newRound = packet.round > this.round;
    if (newRound) {
      this.probe?.mark(`round ${packet.round}`);
      this.round = packet.round;
      this.newestTick = -1;
      this.lastEventId = 0;
      this.sequence = packet.ack;
      this.pending.length = 0;
      this.sentAt.clear();
      this.queue.length = 0;
      this.playout.reset();
      this.fire.reset();
      this.melee.reset();
    }
    this.setStep(state.stepTicks ?? 1);
    const wasEnded = this.ended;
    this.ended = packet.state.phase === "ended";
    this.receivedAt = performance.now();
    if (!this.ready || wasEnded !== this.ended) {
      clearTimeout(this.socketTimer);
      if (!this.ready) this.saveToken(this.token);
      if (!this.ended) this.watchSnapshots(socket);
    }
    this.ready = true;
    this.retryUntil = undefined;
    if (packet.state.tick <= this.newestTick) return;
    this.newestTick = packet.state.tick;
    this.measure(packet.ack);
    if (this.probe) {
      if (this.ended && !wasEnded) this.probe.mark("ended");
      this.probe.arrival(
        this.receivedAt,
        packet.state.tick,
        bytes,
        parseMs,
        this.queue.length,
        this.playout.delayMs,
        this.playout.jitterMs,
        this.latencyMs,
        packet.server,
      );
    }
    const events = packet.events
      .filter((event) => event.id > this.lastEventId)
      .map((event) => (event.type === "destruction" ? { ...event, change: readChange(event.change) } : event));
    for (const event of events) this.lastEventId = Math.max(this.lastEventId, event.id);
    if (events.length) this.callbacks.arrived?.(events);
    const ready = { ...packet, events, history: packet.history?.map(readChange) };
    // A new round, the final whistle and the first snapshot show at once;
    // play continues through the playout queue.
    if (newRound || this.ended || wasEnded || this.shownTick < 0) {
      this.flush();
      this.playout.reset();
      this.playout.arrive(packet.state.tick, this.receivedAt);
      this.show(ready, newRound);
      // Building the battle can take a second or two, and the next snapshots wait behind it.
      if (newRound) this.heldUntil = performance.now() + heldForMs;
      return;
    }
    this.playout.arrive(packet.state.tick, this.receivedAt);
    this.queue.push(ready);
    while (this.queue.length > maxQueuedTicks / this.stepTicks) this.show(this.queue.shift()!, false);
  }

  private measure(ack: number) {
    const sent = this.sentAt.get(ack);
    if (sent === undefined) return;
    const sample = this.receivedAt - sent;
    this.latencyMs = this.latencyMs === undefined ? sample : this.latencyMs + (sample - this.latencyMs) * 0.1;
    for (const sequence of this.sentAt.keys()) if (sequence <= ack) this.sentAt.delete(sequence);
  }

  private show(packet: StatePacket, newRound: boolean) {
    this.pending = this.pending.filter((input) => input.sequence > packet.ack);
    // The player's own shots this page already showed at the trigger aren't shown twice.
    const own = (e: StatePacket["events"][number]) => e.type === "fire" && e.actor === this.seat && e.emplacement === undefined;
    let skip = this.fire.confirm(packet.ack, packet.events.filter(own).length, this.viewTick ?? packet.state.tick);
    if (skip) packet = { ...packet, events: packet.events.filter((e) => !(own(e) && skip-- > 0)) };
    this.shownAck = packet.ack;
    this.shownFrom = newRound || this.shownTick < 0 ? packet.state.tick : this.shownTick;
    this.shownTick = packet.state.tick;
    if (!this.probe) {
      this.callbacks.state(packet, newRound);
      return;
    }
    const start = performance.now();
    this.callbacks.state(packet, newRound);
    this.probe?.shown(start, packet.state.tick, performance.now() - start);
  }

  private flush() {
    while (this.queue.length) this.show(this.queue.shift()!, false);
  }

  private watchHandshake(socket: WebSocket, wait: number, looks = 0) {
    const due = performance.now() + wait;
    this.socketTimer = setTimeout(() => {
      if (socket !== this.socket || this.closed) return;
      if (performance.now() - due > busyMs && looks < mostRechecks) this.watchHandshake(socket, recheckMs, looks + 1);
      else this.lost(socket);
    }, wait);
  }

  private watchSnapshots(socket: WebSocket, wait = snapshotTimeoutMs - (performance.now() - this.receivedAt), looks = 0) {
    wait = Math.max(0, wait);
    const due = performance.now() + wait;
    this.socketTimer = setTimeout(() => {
      if (socket !== this.socket || this.closed || this.ended) return;
      if (performance.now() - this.receivedAt < snapshotTimeoutMs) this.watchSnapshots(socket);
      // A slow page could otherwise drop a healthy connection, rejoin, spend
      // seconds replaying the round's destruction, and drop it again.
      else if (performance.now() - due > busyMs && looks < mostRechecks) this.watchSnapshots(socket, recheckMs, looks + 1);
      else this.lost(socket);
    }, wait);
  }

  private lost(socket: WebSocket) {
    if (socket !== this.socket || this.closed) return;
    clearTimeout(this.socketTimer);
    this.socket = undefined;
    this.received = undefined;
    this.flush();
    this.playout.reset();
    this.shownTick = -1;
    this.viewTick = undefined;
    this.pending.length = 0;
    this.sentAt.clear();
    this.copies.clear();
    this.fire.reset();
    this.melee.reset();
    this.ready = false;
    socket.close();
    this.probe?.mark("connection lost");
    // Without a token there is no seat to hold yet, so nothing on screen changes.
    const newcomer = !this.token;
    if (this.retryUntil === undefined) {
      this.retryUntil = Date.now() + (newcomer ? firstJoinMs : reconnectMs);
      if (!newcomer) this.callbacks.reconnecting();
    }
    const remaining = this.retryUntil - Date.now();
    if (remaining <= 0) {
      this.fail(newcomer ? "The connection to the squad closed." : "Could not reconnect within a minute.");
      return;
    }
    this.retryTimer = setTimeout(() => this.connect(), Math.min(retryIntervalMs, remaining));
  }

  private disconnect() {
    this.closed = true;
    globalThis.removeEventListener?.("pagehide", this.leaving);
    this.saveToken();
    clearTimeout(this.retryTimer);
    clearTimeout(this.socketTimer);
    this.socket?.close();
  }

  private fail(message: string, setup?: CoopSetup) {
    this.disconnect();
    this.callbacks.error(message, setup);
  }

  /** Rejoins the seat, which sends the round's whole destruction history again. */
  resync() {
    this.probe?.mark("resync");
    if (this.socket && !this.closed) this.lost(this.socket);
  }

  /** Starts the round now with whoever is waiting, alone included. */
  startNow() {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify({ type: "start" }));
  }

  leave() {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify({ type: "leave" }));
    this.disconnect();
  }

  /** The squad leader's pick of where the next round fights. */
  next(setup: CoopSetup) {
    if ((!this.canMuster() && (!this.ended || !this.ready)) || this.socket?.readyState !== WebSocket.OPEN || this.closed) return false;
    this.socket.send(JSON.stringify({ type: "next", round: this.round, setup }));
    return true;
  }

  private canMuster() {
    return this.mustering && this.round === 0 && !this.ended;
  }

  /** Before the first round: ready with this kit, or not (null). */
  readyUp(kit: Loadout | null) {
    if (!this.canMuster() || this.socket?.readyState !== WebSocket.OPEN || this.closed) return false;
    this.socket.send(JSON.stringify({ type: "ready", kit, look: this.look?.() }));
    return true;
  }

  /** The squad leader lists the squad on the open squads board, or takes it off. */
  list(listed: boolean) {
    if (this.socket?.readyState !== WebSocket.OPEN || this.closed) return false;
    this.socket.send(JSON.stringify({ type: "listed", listed }));
    return true;
  }

  /** Reports another player in a public battle, which calls a vote on removing them (src/coop/fair-play.ts). */
  report(seat: Seat, reason: ReportReason) {
    if (this.socket?.readyState !== WebSocket.OPEN || this.closed) return false;
    this.socket.send(JSON.stringify({ type: "report", seat, reason }));
    return true;
  }

  /** Answers the battle's running vote. */
  vote(yes: boolean) {
    if (this.socket?.readyState !== WebSocket.OPEN || this.closed) return false;
    this.socket.send(JSON.stringify({ type: "vote", yes }));
    return true;
  }

  rematch(kit: Loadout | null) {
    if (!this.ended || !this.ready || this.socket?.readyState !== WebSocket.OPEN || this.closed) return false;
    this.socket.send(JSON.stringify({ type: "rematch", round: this.round, kit }));
    return true;
  }

  /** The squad leader takes everyone into a public battle. */
  goOnline() {
    if ((!this.canMuster() && (!this.ended || !this.ready)) || this.socket?.readyState !== WebSocket.OPEN || this.closed) return false;
    this.socket.send(JSON.stringify({ type: "online" }));
    return true;
  }

  /** This player's vote on where to fight next (src/coop/ballot.ts). */
  ballot(choice: number) {
    if (!this.ended || !this.ready || this.socket?.readyState !== WebSocket.OPEN || this.closed) return false;
    this.socket.send(JSON.stringify({ type: "ballot", round: this.round, choice }));
    return true;
  }

  /**
   * Sends one tick's input. local: the shown copy of the player's soldier;
   * with it, returns true when the input fires a shot the page should show
   * now (src/coop/fire-prediction.ts).
   */
  input(
    command: Command,
    signals?: { salute: boolean; rally: boolean; spot?: boolean; point?: Vec; watch?: number; back?: boolean },
    local?: Soldier,
  ) {
    if (!this.ready || this.socket?.readyState !== WebSocket.OPEN || this.closed || this.ended) return false;
    if (this.socket.bufferedAmount > 8192) {
      this.probe?.input(performance.now(), 0, this.socket.bufferedAmount);
      return false;
    }
    const yaw = Math.atan2(Math.sin(command.yaw), Math.cos(command.yaw));
    const message: RoundInput = { type: "input", round: this.round, sequence: ++this.sequence, command: { ...command, yaw } };
    if (this.latencyMs !== undefined && this.sequence % (pingEveryTicks / this.stepTicks) === 0)
      message.ping = Math.min(9999, Math.round(this.latencyMs));
    if (signals?.salute) message.salute = true;
    if (signals?.rally) message.rally = true;
    if (signals?.spot) message.spot = true;
    if (signals?.spot && signals.point) message.point = signals.point;
    if (signals?.watch !== undefined) message.watch = signals.watch;
    // A late snapshot: the screen carries soldiers on past the newest (lead),
    // so the sights were on where they'd be that much later.
    if (this.viewTick !== undefined && this.viewTick >= 0) message.view = Math.round((this.viewTick + this.lead * this.span) * 10) / 10;
    if (this.probe && this.sequence % (pingEveryTicks / this.stepTicks) === 0) message.profile = true;
    const text = JSON.stringify(message);
    this.socket.send(text);
    this.probe?.input(performance.now(), text.length, this.socket.bufferedAmount);
    this.pending.push(message);
    const maxHistory = maxHistoryTicks / this.stepTicks;
    if (this.pending.length > maxHistory) this.pending.shift();
    this.sentAt.set(message.sequence, performance.now());
    if (this.sentAt.size > maxHistory * 2) this.sentAt.delete(this.sentAt.keys().next().value!);
    if (!local || this.shownTick < 0) return false;
    // The server takes one input a step, so this one lands about as many
    // steps after the shown snapshot as it is inputs after that one's last.
    const serverTick = this.shownTick + (message.sequence - this.shownAck) * this.stepTicks,
      viewTick = this.viewTick ?? this.shownTick;
    this.melee.input(local, command, message.sequence, serverTick, viewTick, signals?.back);
    const brace = local.weapon === "machineGun" ? lmgBrace(local, this.map) : undefined;
    return this.fire.input(local, command, message.sequence, serverTick, viewTick, brace);
  }

  /**
   * Applies the snapshots now due and returns how far the screen is between
   * the previous snapshot (0) and the current one (1).
   */
  alpha(now: number) {
    if (this.frameAt !== undefined && now - this.frameAt > heldFrameMs) this.heldUntil = now + heldForMs;
    this.frameAt = now;
    const tick = this.playout.tick(now);
    while (this.queue.length && tick > this.shownTick) this.show(this.queue.shift()!, false);
    if (this.shownTick <= this.shownFrom) {
      this.viewTick = this.shownTick;
      this.lead = 0;
      return 1;
    }
    const raw = (tick - this.shownFrom) / (this.shownTick - this.shownFrom);
    this.lead = this.queue.length ? 0 : Math.max(0, Math.min(raw - 1, bridgeTicks / (this.shownTick - this.shownFrom)));
    const alpha = Math.max(0, Math.min(1, raw));
    this.viewTick = this.shownFrom + alpha * (this.shownTick - this.shownFrom);
    return alpha;
  }

  /**
   * How far past the newest snapshot the screen runs while the next is late,
   * as a share of the gap between the two shown (0 to 1). The renderer
   * carries other soldiers on by that much of their last move, so a late
   * snapshot doesn't stand the battlefield still.
   */
  lead = 0;

  /** Ticks between the two snapshots the screen is drawn between (the renderer's tickSpan). */
  get span() {
    return Math.max(this.stepTicks, this.shownTick - this.shownFrom);
  }

  connection(now: number): ConnectionStats {
    return {
      latencyMs: this.latencyMs,
      jitterMs: this.playout.jitterMs,
      bufferMs: this.playout.delayMs,
      silentMs: this.ready ? now - this.receivedAt : Infinity,
      pageHeld: now < this.heldUntil,
      waiting: this.sequence - this.shownAck,
    };
  }

  // Where the page last laid a field gun it mans (see predict).
  private lay?: { owner: number; yaw: number; pitch: number; at: number };
  /** A snapshot's copy of a manned field gun trails the page's: keep the page's. */
  keepLay(gun: Emplacement) {
    if (this.lay?.owner !== gun.owner) return;
    gun.yaw = this.lay.yaw;
    gun.pitch = this.lay.pitch;
    gun.seat = fieldGunSeat(gun);
  }
  /**
   * The player's own soldier as this frame should draw it: the shown
   * snapshot's copy walked on through every input the server hadn't taken
   * yet. `fraction` is how far the page is toward its next input (0 to 1),
   * so the soldier glides between steps on a fast screen instead of moving
   * once a step. When a snapshot puts the soldier somewhere a
   * little different from where this page had walked it (the server took an
   * input a tick late, a lag spike), the difference is eased out over a
   * tenth of a second instead of jumping the eye.
   */
  predict(game: Game, yaw: number, pitch: number, firstPerson: boolean, fraction = 1, now = performance.now()): Soldier | undefined {
    const base = game.localPlayer;
    this.drawn = undefined;
    // At a machine gun or mortar the gun is laid by the mouse at once; the
    // server's copy trails it by the round trip. In a tank the eye and the
    // aim point follow the mouse while the hull goes as the server drives it.
    const gun = base.hp > 0 && !base.downed ? mountedGun(game, base) : undefined;
    // A field gun's handwheels turn it slowly: the page turns its own copy
    // at the same pace from where it last laid it, as the server will.
    if (gun?.field) {
      this.predicted = undefined;
      const last = this.lay?.owner === gun.owner ? this.lay : { yaw: gun.yaw, pitch: gun.pitch, at: now };
      const ticks = Math.max(0, Math.min(4, ((now - last.at) * coopTickRate) / 1000));
      const laid = layFieldGun({ baseYaw: gun.baseYaw, yaw: last.yaw, pitch: last.pitch }, yaw, pitch, ticks);
      this.lay = { owner: gun.owner, ...laid, at: now };
      Object.assign(gun, laid);
      gun.seat = fieldGunSeat(gun);
      return { ...base, ...gun.seat, ...laid, command: { ...base.command, firstPerson } };
    }
    this.lay = undefined;
    if (gun) {
      this.predicted = undefined;
      const aim = gunAim(gun, yaw, pitch);
      gun.yaw = aim.yaw;
      gun.pitch = aim.pitch;
      return { ...base, ...aim, command: { ...base.command, firstPerson } };
    }
    // On a motorcycle the server moves the soldier with the machine; the
    // eye and the gun follow the mouse at once.
    if (base.hp > 0 && base.sidecar !== undefined && !base.downed) {
      this.predicted = undefined;
      return { ...base, yaw, pitch: riderPitch(pitch), command: { ...base.command, firstPerson } };
    }
    if (base.hp > 0 && base.tank !== undefined && !base.downed) {
      this.predicted = undefined;
      return { ...base, yaw, pitch: Math.max(-0.5, Math.min(0.5, pitch)), command: { ...base.command, firstPerson } };
    }
    // Behind a friend on his horse, in an aeroplane (src/missions/) or on a timber sledge (src/timber-slides.ts):
    // the seat is the server's, the look is his own.
    if (base.hp > 0 && (base.aloft || base.slide || base.behind !== undefined)) {
      this.predicted = undefined;
      return { ...base, yaw, pitch, command: { ...base.command, firstPerson } };
    }
    // A thrust or charge: the server's lunge, drawn on the page's clock from
    // the key press (src/coop/melee-prediction.ts).
    const viewTick = this.viewTick ?? this.shownTick;
    if (base.hp > 0 && base.melee && !base.downed) {
      this.predicted = undefined;
      return { ...base, melee: this.melee.drawn(base.melee, this.shownAck, viewTick), command: { ...base.command, firstPerson } };
    }
    if (!walkingFreely(base)) {
      this.predicted = undefined;
      return;
    }
    const movement = {
      tick: game.tick,
      dt: this.stepTicks,
      map: game.map,
      collision: game.collision,
      rain: game.rain,
      rainSince: game.rainSince,
      tanks: game.tanks,
    };
    const maxReplay = maxReplayTicks / this.stepTicks;
    const walked = this.walk(movement, { ...base }, this.pending.slice(0, maxReplay), this.shownAck);
    const { soldier: player, before } = walked;
    const last = this.predicted,
      correction = this.correction;
    const dt = last ? Math.max(0, Math.min(0.25, (now - last.at) / 1000)) : 0;
    const keep = Math.exp(-correctionRate * dt);
    correction.x *= keep;
    correction.y *= keep;
    correction.z *= keep;
    if (last && last.round === this.round && last.shownTick !== this.shownTick && last.sequence >= this.shownAck) {
      // Where the previous frame's walk would have reached with this frame's inputs.
      const newer = this.pending.filter((input) => input.sequence > last.sequence).slice(0, maxReplay);
      const was = this.walk({ ...movement, tick: last.tick }, { ...last.soldier }, newer, last.sequence).soldier;
      const gap = { x: was.x - player.x, y: was.y - player.y, z: was.z - player.z };
      if (Math.hypot(gap.x + correction.x, gap.z + correction.z) < maxCorrection) {
        correction.x += gap.x;
        correction.y += gap.y;
        correction.z += gap.z;
      } else correction.x = correction.y = correction.z = 0;
    }
    this.predicted = {
      soldier: player,
      sequence: walked.sequence,
      tick: walked.tick,
      shownTick: this.shownTick,
      round: this.round,
      at: now,
    };
    // Drawn between the last two steps, as a solo game draws between ticks.
    const t = Math.max(0, Math.min(1, fraction));
    // The weapon kicks and the view climbs from the shots this page showed;
    // the server's copy of them is a round trip late.
    // Mid-climb the eye answers the mouse at once, held within the climb's look limit.
    const look = player.mantle ? mantleLook(player.mantle, yaw) : yaw;
    const drawn: Soldier = {
      ...player,
      yaw: look,
      pitch,
      command: { ...player.command, firstPerson },
      ...this.fire.recoil,
      lastShotAt: this.fire.lastShotAt,
    };
    drawn.x = before.x + (player.x - before.x) * t + correction.x;
    drawn.y = before.y + (player.y - before.y) * t + correction.y;
    drawn.z = before.z + (player.z - before.z) * t + correction.z;
    // V pressed and not yet taken: the thrust starts here at once.
    drawn.melee = this.melee.drawn(null, this.shownAck, viewTick);
    this.drawn = drawn;
    return drawn;
  }

  /** Walks a copy of the soldier through inputs until one only the server can play. */
  private walk(movement: Movement, soldier: Soldier, inputs: readonly RoundInput[], sequence: number) {
    // A hop or fall in flight is stepped in place; the copy it came from keeps its own.
    if (soldier.hop) soldier.hop = { ...soldier.hop };
    if (soldier.fall) soldier.fall = { ...soldier.fall };
    if (soldier.horse) soldier.horse = { ...soldier.horse };
    if (soldier.mantle) soldier.mantle = { ...soldier.mantle };
    let before = { x: soldier.x, y: soldier.y, z: soldier.z };
    for (const { command, sequence: s } of inputs) {
      const from = { x: soldier.x, y: soldier.y, z: soldier.z };
      if (!walkStep(movement, soldier, command)) break;
      before = from;
      sequence = s;
    }
    return { soldier, before, sequence, tick: movement.tick };
  }
}
