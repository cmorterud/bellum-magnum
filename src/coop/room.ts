import { battleSeconds } from "../battle-length";
import { wireTurn } from "../gunner-turn";
import { recordShapes, type DestructionChange } from "../destruction";
import { issue } from "../sim/spawning";
import type { Loadout } from "../loadouts";
import { fortVauxMap } from "../fort-vaux-map";
import type { MapDefinition } from "../map";
import { HitHistory, rewindTicks } from "../lag-compensation";
import { Game } from "../simulation";
import { WorldCollision } from "../collision-world";
import type { Event, Soldier } from "../sim-types";
import { foldCommands, idle, type Command } from "../command";
import type { StepTicks } from "../engine/tick";
import {
  coopSeats,
  coopTeamSize,
  roomSeats,
  coopTickRate,
  rallyCooldownTicks,
  rallyVisibleTicks,
  saluteCooldownTicks,
  seatSides,
  SentCopies,
  SentObject,
  SentTree,
  wireChange,
  type WireChange,
  wireDrop,
  wireHalfTick,
  wireSnapshot,
  type CoopSetup,
  type Input,
  type RallyPoint,
  type Seat,
  type Snapshot,
  type WireSnapshot,
} from "./protocol";
import { askJob, createJob } from "../squad-job";
import { mapTraits } from "../map-traits";
import { RoomDrill } from "./drill";
import { newPace } from "../missions/pacing";
import type { MissionResume } from "../missions/types";
import { walkStep, walkingFreely } from "./prediction";
import { beckonDurationTicks, beckonHandsFree, saluteActive, saluteHandsFree } from "./salute";
import { localSoldierSnapshot, soldierSnapshot } from "./soldier-snapshot";
import { SoldierRelay, type RelayView } from "./soldier-relay";
import type { PlayerLook } from "../player-look";
import { reinforcementsLeft } from "../reinforcements";
import { pointOut, spotShowing, type SpotMark } from "../spotting";
import { spiesFull } from "../spy";
import { warmTankRoutes, type Tank } from "../tanks";
import { roundHonours, RoundLedger, type RoundHonours } from "../round-honours";
import { allowedRewind, FairPlayStats, fairPlayRules, StepBudget } from "./fair-play";

const inputExpiresMs = 500;
// Under shellfire the routes are redrawn without a pause, 10% of the work on Mons at 64 a tick
// (2026-12-28). At half that a new breach is on the bots' map some ten seconds later.
export const coopNavigationChecks = 32;
export const coopNavigationSteps = 32;
// Ticks of inputs kept waiting; the room counts it, like steadyPendingInputs,
// in steps, of which there are two to a tick at 60 Hz.
const maxPendingInputs = 8;
// Inputs arrive at the step rate and one is used per step, so a backlog left
// by a lag spike would otherwise stay for the rest of the match as added
// input delay. Above this depth (in ticks) the two oldest are folded together each step,
// the older one's walking step taken as well so the soldier ends up where the
// player's own page walked it (src/coop/prediction.ts).
const steadyPendingInputs = 3;
// Below that, a standing backlog (never fewer than two waiting for half a
// second) is a tick of delay the player feels on every shot and jump while
// the cushion it gives against jitter goes unused; one input is folded away.
// A momentary bunch from jitter is left alone: folding it would leave the
// next late input nothing to stand in for it. (Measured, Fort Vaux, 40 ms
// round trip: input to confirm 105 -> ~75 ms.)
const standingTicks = 15;
// A tick with no input keeps the last one's aim, trigger and stance but
// takes no step: the player's page hasn't walked that step either. When the
// late input lands within this many ticks, the next tick walks it as well as
// its own (folded, as above). Later than that the page never sent it (a
// stalled page drops what it can't send), and the soldier stood, as the page
// predicted.
const owedTicks = 8;
export function foldInputs(older: Input, newer: Input): Input {
  const command = foldCommands(older.command, newer.command);
  const input: Input = { ...newer, command };
  if (older.salute) input.salute = true;
  if (older.rally) input.rally = true;
  if (older.spot && !newer.spot) {
    input.spot = true;
    if (older.point) input.point = older.point;
  }
  return input;
}
// Held stances and views (crouch, prone, first person, aim) don't count: a
// player can hold those and walk away. Movement, looking round, any press,
// a call or a kit change does.
const activePresses = [
  "sprint",
  "fire",
  "reload",
  "mantle",
  "grenade",
  "smoke",
  "melee",
  "interact",
  "deployGun",
  "packGun",
  "redeploy",
  "whistle",
  "order",
  "kick",
  "callWave",
  "valour",
] as const;
export function activeInput({ command: c, salute, rally, spot }: Input, view: { yaw: number; pitch: number }) {
  return (
    c.x !== 0 ||
    c.z !== 0 ||
    salute ||
    rally ||
    spot ||
    activePresses.some((key) => c[key]) ||
    !!(c.equip || c.loadout || c.artillery || c.flare || c.gasStrike || c.build || c.drive?.throttle || c.drive?.turn) ||
    Math.abs(c.yaw - view.yaw) > 0.002 ||
    Math.abs(c.pitch - view.pitch) > 0.002
  );
}
const inputState = (stepTicks: StepTicks) => ({
  pending: [] as Input[],
  received: 0,
  applied: 0,
  lastReceivedAt: -Infinity,
  last: idle(),
  // Ticks that took no step, waiting for the inputs that should have walked them.
  owed: [] as number[],
  // While dead, the comrade on the player's screen (Input.watch).
  watch: undefined as number | undefined,
  // Ticks the player's screen trails the server, from their latest input.
  lag: 0,
  // When the player last did anything (src/coop/protocol.ts coopIdleWarnMs).
  activeAt: -Infinity,
  view: { yaw: 0, pitch: 0 },
  // Since the room opened, for src/coop/room-stats.ts.
  arrived: 0,
  folded: 0,
  backlogMax: 0,
  // The fewest inputs waiting at any tick since standingSince.
  standingMin: Infinity,
  standingSince: 0,
  // Fair play (src/coop/fair-play.ts): steps in hand for folded inputs, the
  // page's last measured round trip, and what this player did with the seat.
  steps: new StepBudget(fairPlayRules.stepBurstTicks / stepTicks),
  ping: undefined as number | undefined,
  fair: new FairPlayStats(),
});

// Each tick's share for the bots here (BotScheduler.pace). At 0.3, steps over their time
// fell from 12% to 7% on Mons and 7% to 4% on Gallipoli, and 0.15 did no better (Node with no
// optimizing compiler, 2026-12-28). At a quarter bots still passed every progress battle.
const roomPace = 0.25;
// In a big battle each bot plans every third tick, ten times a second, and carries its order
// in between: 17% less work a step on Mons with 64 men. That room used all the processor time
// its server gave it and was then stopped for a second at a time (2026-12-28).
const roomThinking = { soldiers: 40, stride: 3 };

export class CoopRoom {
  readonly game: Game;
  // The seats this room has: a squad's four, or a public battle's (src/coop/protocol.ts roomSeats).
  readonly seats: readonly Seat[];
  private readonly inputs: ReturnType<typeof inputState>[];
  private readonly salutes: number[];
  private readonly rallies: (RallyPoint | null)[];
  private readonly spots: (SpotMark | null)[];
  /** How each seat's player looks to the others; null for a bot. */
  readonly looks: (PlayerLook | null)[];
  private events: Event[] = [];
  // Every destruction change of the round, in order, for a player who joins
  // again (src/destruction.ts replayDestruction). Kept only as sent, each
  // serialized once: the changes themselves name every cell a shell dug, 18 MB
  // by the end of a round on Ypres, where a room has 128 MB for everything.
  private readonly historyWire: string[] = [];
  private readonly relay: SoldierRelay;
  private readonly sent: { cards: SentCopies; drops: SentCopies; rest: SentTree; relay: SoldierRelay };
  readonly setup: CoopSetup;
  private readonly ledger = new RoundLedger();
  private ended?: RoundHonours;
  /** Basic training, on the Training Grounds. */
  readonly drill?: RoomDrill;

  // map: the battlefield setup.map names (src/coop/maps.ts loads it).
  // kits: one per seat that starts with a player in it; an empty seat
  // (missing or null) is a bot until someone joins it.
  // standTo: ticks the round holds at the start for the match intro (src/match-intro.ts).
  // seconds: a short test round's length; it also cuts attack and defend short.
  // stepTicks: how far each step carries the clock (src/engine/tick.ts): half a tick runs the room at 60 Hz.
  constructor(
    kits: readonly (Loadout | null | undefined)[],
    seconds?: number,
    setup: CoopSetup = { map: "fort-vaux", tanks: false, rain: false, side: "blue", difficulty: "regular", mode: "map" },
    map: MapDefinition = fortVauxMap,
    standTo = 0,
    readonly stepTicks: StepTicks = 1,
    attempt = 0,
    seed = 12345,
    missionFrom?: MissionResume,
  ) {
    if (map.id !== setup.map) throw Error(`Room set up for ${setup.map} was given ${map.id}`);
    this.setup = setup;
    this.seats = coopSeats.slice(0, roomSeats(setup, coopTeamSize(map)));
    this.relay = new SoldierRelay(stepTicks);
    this.sent = { cards: new SentCopies(), drops: new SentCopies(), rest: new SentTree(), relay: this.relay };
    this.inputs = this.seats.map(() => inputState(stepTicks));
    this.salutes = this.seats.map(() => -saluteCooldownTicks);
    this.rallies = this.seats.map(() => null);
    this.spots = this.seats.map(() => null);
    this.looks = this.seats.map(() => null);
    this.game = new Game(
      new WorldCollision(map),
      true,
      (seconds ?? battleSeconds(map)) * coopTickRate,
      seed,
      { difficulty: setup.difficulty ?? "regular" },
      {
        map,
        humanPlayerIds: this.seats.filter((seat) => kits[seat]),
        teamSize: coopTeamSize(map),
        tanks: setup.tanks,
        rain: setup.rain,
        presetWalls: setup.presetWalls,
        humanTeam: setup.side,
        humanSides: seatSides(setup),
        standTo,
        stepTicks,
        attempt,
        missionFrom,
        capDuration: seconds !== undefined,
      },
    );
    // A mission taken up where the squad failed is laid out already changed (the airship's torn deck):
    // pages start from the untouched map, so they are told like any other change.
    this.events.push(...this.game.events.filter((e) => e.type === "destruction"));
    this.keepChanges(this.game.events);
    // Behind the lines of an enemy who is all bots: not for a split squad, nor in a public battle.
    if (!setup.versus && !setup.public) this.game.job = createJob(this.game, setup.side);
    for (const seat of this.seats) {
      const kit = kits[seat];
      if (kit) this.game.selectLoadout(this.game.players[seat], kit);
    }
    // One Worker runs the whole battle on one thread. Measured on Spring
    // Offensive at 32 a side (2026-12-06), rebuilding the route graph after
    // shellfire took 37% of the server's time in slices of up to 73 ms, and
    // these spikes held back both players' snapshots. A quarter of the rebuild
    // budget per tick, counted rather than timed, keeps ticks short. Under
    // Spring's shellfire a rebuild restarted at every crater almost never
    // finished (8 graphs in 90 s, a quarter of the tick, slices to 25 ms, and
    // each spike went straight onto players' round trip), so here a rebuild
    // runs to its end and the next catches up: 15 graphs, slices under 13 ms,
    // tick p95 22 -> 11 ms (2026-12-07). (Bots
    // deciding every other tick once made a reloaded guest fall behind at the
    // rematch in the browser test; now a big battle's do, see roomThinking.)
    this.game.navigationChecks = coopNavigationChecks;
    this.game.navigationSteps = coopNavigationSteps;
    this.game.navigationRestart = false;
    this.game.scheduler.pace = roomPace;
    if (this.game.players.length >= roomThinking.soldiers) this.game.botThinkStride = roomThinking.stride;
    this.game.hitHistory = new HitHistory();
    warmTankRoutes(this.game);
    if (mapTraits(map).practice) this.drill = new RoomDrill(this.game);
  }

  /** Seats a player in their soldier's place: a bot until now, wherever it stands. */
  join(seat: Seat, kit: Loadout, look?: PlayerLook) {
    const ids = this.game.humanPlayerIds,
      p = this.game.players[seat];
    if (!ids.includes(seat)) {
      ids.push(seat);
      // The bot's name goes; the newcomer's own comes with his first inputs.
      p.name = undefined;
    }
    // A newcomer's inputs count from one again.
    this.inputs[seat] = inputState(this.stepTicks);
    this.rallies[seat] = this.spots[seat] = null;
    this.looks[seat] = look ?? null;
    // Whoever had the seat before took his picks along. What he had fitted stays on the gun until the kit is handed out
    // anew, with the rounds that go with it: one taken over at a mounted gun held ten in a magazine of five.
    p.masteries = p.mastery = undefined;
    this.handKit(p, kit);
    p.command = idle();
  }

  /** Changes kit on the spot unless the soldier is busy with a gun, tank or wound; then the kit comes with the next life. */
  private handKit(p: Soldier, kit: Loadout) {
    // With two spies on his side already he is a rifleman, not whatever the bot before him was.
    if (kit === "spy" && spiesFull(this.game, p)) kit = "rifleman";
    this.game.selectLoadout(p, kit);
    if (p.hp > 0 && !p.downed && p.tank === undefined && p.mountedGun === undefined && !p.mantle && !p.unarmed && p.pendingLoadout === kit)
      issue(this.game, p, kit);
  }

  /**
   * A player back from a dropped connection takes his soldier as the bot left him. If the bot fell
   * meanwhile and came back with another kit, the player gets his own again.
   */
  takeBack(seat: Seat, kit: Loadout, look?: PlayerLook) {
    const ids = this.game.humanPlayerIds,
      p = this.game.players[seat];
    if (!ids.includes(seat)) ids.push(seat);
    p.name = undefined;
    this.looks[seat] = look ?? null;
    this.inputs[seat] = inputState(this.stepTicks);
    if ((p.pendingLoadout ?? p.loadout) !== kit) this.handKit(p, kit);
    p.command = idle();
  }

  /** Hands an empty seat's soldier back to its bot. */
  leave(seat: Seat) {
    const ids = this.game.humanPlayerIds,
      at = ids.indexOf(seat);
    if (at >= 0) {
      ids.splice(at, 1);
      this.game.players[seat].name = undefined;
    }
    this.clearInput(seat);
    this.rallies[seat] = this.spots[seat] = this.looks[seat] = null;
    // Bots carry the standard kit from their next life on.
    this.game.players[seat].masteries = undefined;
    // And none of them is a spy.
    if (this.game.players[seat].pendingLoadout === "spy") this.game.players[seat].pendingLoadout = undefined;
  }

  seated(seat: Seat) {
    return this.game.humanPlayerIds.includes(seat);
  }

  /** Starts a seat's idle clock afresh: a round, a join or a return. */
  markActive(seat: Seat, now: number) {
    this.inputs[seat].activeAt = now;
  }

  /** How long the player in a seat has done nothing, in ms. */
  idleMs(seat: Seat, now: number) {
    return Math.max(0, now - this.inputs[seat].activeAt);
  }

  /**
   * Whether the battle leaves this player nothing to do but watch: fallen, with
   * no men left on his side to come back as. In a mission also down until
   * someone helps, on his way in an aeroplane or under a parachute, or carried
   * along by his horse. That is not being idle, however long it lasts.
   */
  private waitsHisTurn(seat: Seat) {
    const p = this.game.players[seat];
    if (p.hp <= 0 && !reinforcementsLeft(this.game, p.team)) return true;
    // Through with a step of Basic training that a friend is still at.
    if (this.drill?.basic.waits(seat)) return true;
    return !!this.game.mission && (p.hp <= 0 || !!p.downed || !!p.aloft || p.chute !== undefined || !!p.horse);
  }

  input(seat: Seat, input: Input, now: number) {
    const state = this.inputs[seat];
    if (input.sequence <= state.received) return;
    if (activeInput(input, state.view) || this.waitsHisTurn(seat)) state.activeAt = now;
    state.view = { yaw: input.command.yaw, pitch: input.command.pitch };
    state.received = input.sequence;
    state.lastReceivedAt = now;
    state.arrived++;
    state.pending.push(input);
    if (input.ping !== undefined) state.ping = input.ping;
    state.watch = input.watch;
    state.backlogMax = Math.max(state.backlogMax, state.pending.length);
    if (state.pending.length > maxPendingInputs / this.stepTicks) this.walkFolded(seat, this.fold(state).command);
  }

  private fold(state: ReturnType<typeof inputState>) {
    const pending = state.pending,
      older = pending.shift()!;
    pending[0] = foldInputs(older, pending[0]);
    state.folded++;
    return older;
  }

  /** Whether folding the oldest input away costs the soldier nothing: its step can be walked, or it has none. */
  private foldsWhole(seat: Seat) {
    return !walkingFreely(this.game.players[seat]) || this.walksFolded(seat, this.inputs[seat].pending[0].command);
  }
  private walksFolded(seat: Seat, command: Command) {
    const player = this.game.players[seat];
    // A climb keeps the clock, not the inputs: a folded tick doesn't hurry
    // it, and a jump press carries into the newer input for the tick to start.
    return (
      walkingFreely(player) && !player.mantle && !command.mantle && !!command.crouch === player.crouched && !!command.prone === player.prone
    );
  }

  /**
   * The walking step of an input folded into the next, so the tick moves the
   * soldier through both as the player's page did. Only a plain walk in the
   * same stance; anything else keeps the newer input alone.
   */
  private walkFolded(seat: Seat, command: Command) {
    const player = this.game.players[seat];
    // Paid for by a step that took no input: a page can't walk faster by sending more.
    if (!this.walksFolded(seat, command) || !this.inputs[seat].steps.take()) return;
    const g = this.game;
    walkStep(
      { tick: g.tick, dt: g.stepTicks, map: g.map, collision: g.collision, rain: g.rain, rainSince: g.rainSince, tanks: g.tanks },
      player,
      command,
    );
  }

  /** Whether a backlog of two or more has stood for standingTicks; restarts the watch when it has. */
  private standing(state: ReturnType<typeof inputState>, tick: number) {
    state.standingMin = Math.min(state.standingMin, state.pending.length);
    if (tick - state.standingSince < standingTicks) return false;
    const stood = state.standingMin >= 2;
    state.standingMin = Infinity;
    state.standingSince = tick;
    return stood;
  }

  /** Running input counts for a seat; backlogMax restarts at each call. */
  inputCounts(seat: Seat) {
    const state = this.inputs[seat],
      counts = { arrived: state.arrived, folded: state.folded, backlogMax: state.backlogMax };
    state.backlogMax = state.pending.length;
    return counts;
  }

  /** What the player in a seat has done with it, for src/coop/fair-play.ts. */
  fairPlay(seat: Seat) {
    const state = this.inputs[seat];
    return { stats: state.fair, refusedSteps: state.steps.refused * this.stepTicks };
  }

  /** Inputs waiting for a tick; more than a couple means added delay. */
  backlog(seat: Seat) {
    return this.inputs[seat].pending.length;
  }

  clearInput(seat: Seat) {
    const state = this.inputs[seat];
    state.pending.length = 0;
    state.applied = state.received;
    state.lastReceivedAt = -Infinity;
    state.last = idle();
    state.lag = 0;
    state.owed.length = 0;
  }

  step(now: number) {
    if (this.game.phase === "ended") return;
    this.game.walkHeld.clear();
    const commands = new Map<Seat, Command>();
    for (const seat of this.seats) {
      if (!this.seated(seat)) continue;
      const state = this.inputs[seat];
      if (now - state.lastReceivedAt >= inputExpiresMs) {
        this.clearInput(seat);
        continue;
      }
      const tick = this.game.tick,
        player = this.game.players[seat];
      while (state.owed.length && tick - state.owed[0] > owedTicks) state.owed.shift();
      // A late input catches up the step its tick didn't take.
      // Not one whose step can't be walked (it crouches, jumps): that one gets
      // a step of its own, and the next is folded.
      const late = state.owed.length > 0 && state.pending.length > 1,
        deep = state.pending.length > steadyPendingInputs / this.stepTicks;
      const folds = late || deep || this.standing(state, tick);
      if (folds && (this.foldsWhole(seat) || state.pending.length > maxPendingInputs / 2 / this.stepTicks)) {
        this.walkFolded(seat, this.fold(state).command);
        if (late) state.owed.shift();
      }
      const entry = state.pending.shift();
      let command: Command;
      if (entry) {
        state.applied = entry.sequence;
        command = entry.command;
        // Shots this step are fired at its end, judged no further back than
        // this page's own round trip allows.
        const claimed = rewindTicks(tick + this.stepTicks, entry.view, this.stepTicks),
          allowed = allowedRewind(state.ping, coopTickRate);
        if (claimed > allowed) state.fair.rewindClamped++;
        state.lag = Math.min(claimed, allowed);
        const lastRally = this.rallies[seat];
        if (entry.rally && player.hp > 0 && !command.redeploy && (!lastRally || tick - lastRally.tick >= rallyCooldownTicks)) {
          const { x, y, z } = player;
          const point: RallyPoint = { tick, at: { x, y, z } };
          if (beckonHandsFree(player, tick, command)) point.beckon = true;
          this.rallies[seat] = point;
        }
        // "Follow me" is also his yes to a job that is offered.
        if (entry.rally) askJob(this.game, player);
        if (entry.spot && player.hp > 0) pointOut(this.game, player, this.spots, command, entry.point);
        if (
          entry.salute &&
          tick - this.salutes[seat] >= saluteCooldownTicks &&
          saluteHandsFree(player, tick) &&
          !(
            command.reload ||
            command.melee ||
            command.mantle ||
            command.grenade ||
            command.smoke ||
            command.equip ||
            command.interact ||
            command.redeploy
          )
        )
          this.salutes[seat] = tick;
      } else {
        state.owed.push(tick);
        state.steps.earn();
        this.game.walkHeld.add(seat);
        const { x, z, yaw, pitch, aim, fire, sprint, crouch, prone, firstPerson, interact } = state.last;
        command = { ...idle(), x, z, yaw, pitch, aim, fire, sprint, crouch, prone, firstPerson, interact };
      }
      const rally = this.rallies[seat];
      const saluting = saluteActive(this.salutes[seat], tick);
      if (rally?.beckon && (tick - rally.tick >= beckonDurationTicks || saluting || !beckonHandsFree(player, tick, command)))
        this.rallies[seat] = { tick: rally.tick, at: rally.at };
      if (saluting) command = { ...command, aim: false, fire: false };
      if (entry) state.last = command;
      commands.set(seat, command);
      this.game.viewLag.set(seat, state.lag);
    }
    // Seats whose player is away from the keys (or dead) still earn their ticks.
    for (const seat of this.seats) if (this.seated(seat) && !commands.has(seat)) this.inputs[seat].steps.earn();
    this.game.stepPlayers(commands);
    this.drill?.step(commands);
    this.events.push(...this.game.events);
    for (const e of this.game.events) this.ledger.event(this.game, e);
    for (const e of this.game.events) this.name(e);
    const teamOf = (id: number) => this.game.players[id]?.team;
    for (const seat of this.game.humanPlayerIds) this.inputs[seat]?.fair.count(seat, this.game.events, teamOf);
    this.keepChanges(this.game.events);
  }

  private keepChanges(events: readonly Event[]) {
    for (const e of events)
      if (e.type === "destruction") {
        recordShapes(this.game.map, e.change);
        this.remember(e.change);
      }
  }

  /** The round's honours, once it is over. */
  honours(): RoundHonours | undefined {
    if (this.game.phase !== "ended") return;
    return (this.ended ??= roundHonours(this.game, this.ledger, !!this.setup.public));
  }

  remember(change: DestructionChange) {
    this.historyWire.push(JSON.stringify(wireChange(change)));
  }
  /** How many changes the round has seen. */
  get changes() {
    return this.historyWire.length;
  }
  /** Those changes, as a page is sent them (readChange makes them whole). */
  history(): WireChange[] {
    return JSON.parse(this.historyJson());
  }
  /** The same as JSON, for a player who joins again. */
  historyJson() {
    return "[" + this.historyWire.join(",") + "]";
  }
  /** Whether the last step ended a whole tick, when everything has moved, not just the players. */
  get whole() {
    return Number.isInteger(this.game.tick);
  }
  ack(seat: Seat) {
    return this.inputs[seat].applied;
  }
  takeEvents() {
    return this.events.splice(0);
  }
  localSnapshot(seat: Seat) {
    return localSoldierSnapshot(this.game.players[seat]);
  }
  /** The same as JSON for the page this view belongs to: only what changed since the view's last. */
  localFor(seat: Seat, view: RelayView): string {
    return JSON.stringify((view.own ??= new SentObject()).change(this.localSnapshot(seat)));
  }

  /**
   * The next snapshot as sent: cards and still weapons only where they
   * changed since the last. Its soldiers are left out: each player's go in
   * apart (soldiersFor, withSoldiers in src/coop/protocol.ts).
   */
  publishSnapshot(): { snapshot: Snapshot; wire: WireSnapshot } {
    this.published = true;
    this.named.clear();
    const snapshot = this.snapshot();
    return { snapshot, wire: wireSnapshot(snapshot, this.sent) };
  }
  private published = false;
  /** The next snapshot after any step, as sent; whole only after a whole tick, when a page can be given every copy of it. */
  publish(): { snapshot?: Snapshot; wire: WireSnapshot } {
    return this.whole || !this.published ? this.publishSnapshot() : { wire: this.publishHalf() };
  }
  // Soldiers in the events since the last snapshot.
  private readonly named = new Set<number>();
  private name(e: Event) {
    for (const key of ["actor", "target", "killer"] as const) {
      const id = (e as { [key: string]: unknown })[key];
      if (typeof id === "number" && this.game.players[id]) this.named.add(id);
    }
  }
  /**
   * After a half tick, straight after a whole tick's snapshot: what moved on
   * it. The players who stepped, anyone something happened to, rounds and
   * grenades; the rest comes with the whole tick 17 ms later.
   */
  publishHalf(): WireSnapshot {
    const g = this.game;
    for (const id of g.halfStepped) this.named.add(id);
    const poses = [...this.named].sort((a, b) => a - b).map((id) => this.pose(id));
    this.named.clear();
    return wireHalfTick(
      { tick: g.tick, world: g.map.destruction!.revision, projectiles: g.projectiles, grenades: g.grenades },
      poses,
      g.players.length,
      this.sent,
    );
  }
  // A soldier as sent, going as fast as he really is (HitPose.vx): the pages
  // carry him on by it, and the room judges their rounds by the same sum.
  private pose(id: number) {
    const g = this.game,
      p = g.players[id],
      pose = soldierSnapshot(p, g.tick),
      kept = g.hitHistory?.at(g.tick)?.[id];
    if (kept?.alive && kept.x === p.x && kept.z === p.z) {
      pose.vx = kept.vx;
      pose.vz = kept.vz;
    }
    return pose;
  }
  /** The soldiers of the last published snapshot due to a seat's page, as the inside of a JSON list. */
  soldiersFor(seat: Seat, view: RelayView): string {
    const own = this.game.players[seat],
      watched = own?.hp <= 0 ? this.game.players[this.inputs[seat].watch ?? -1] : undefined;
    // A dead player sees the field from the comrade they watch, only ever one of their own side.
    const p = watched && watched.hp > 0 && watched.team === own.team ? watched : own;
    const json = this.relay.json(view, p && !view.everyTick ? { x: p.x, z: p.z, yaw: p.yaw, aim: !!p.command.aim } : undefined);
    // The copies this page now draws from, to judge its rounds against (src/lag-compensation.ts).
    this.game.hitHistory?.pageHeld(seat, this.relay.tick, this.relay.heldTicks(view));
    return json;
  }
  /** A view now holding every soldier of the last published snapshot (the page was sent all its copies). */
  holdsAll(view: RelayView) {
    this.relay.holdsAll(view);
  }
  // Each seat's copies for wireFor without a view of its own (tests and tools).
  private readonly views = new Map<Seat, RelayView>();
  /** The last published snapshot as one seat's page gets it. */
  wireFor(
    wire: WireSnapshot,
    seat: Seat,
    view = this.views.get(seat) ?? this.views.set(seat, { sent: new Map() }).get(seat)!,
  ): WireSnapshot {
    return { ...wire, players: JSON.parse("[" + this.soldiersFor(seat, view) + "]") as WireSnapshot["players"] };
  }

  snapshot(): Snapshot {
    const g = this.game;
    const visible = (point: RallyPoint | null) => (point && g.tick - point.tick < rallyVisibleTicks ? point : null);
    const battle = battleSnapshot(
      g,
      {
        setup: this.setup,
        salutes: [...this.salutes],
        rallies: this.rallies.map(visible),
        spots: this.spots.map((mark) => (spotShowing(mark, g.tick) ? mark : null)),
        looks: [...this.looks],
      },
      (id) => this.pose(id),
    );
    return this.drill ? { ...battle, drill: this.drill.state() } : battle;
  }
}

/**
 * A battle's state as a page draws it: everything but the bots' plans and the
 * squad's own marks, which the caller adds. The co-op room sends it to its
 * players; a solo battle run in a worker (src/sim-worker/) posts it to its page.
 */
export function battleSnapshot(
  g: Game,
  squad: Pick<Snapshot, "setup" | "salutes" | "rallies" | "spots" | "looks">,
  pose = (id: number) => soldierSnapshot(g.players[id], g.tick),
): Snapshot {
  const { readyAt, missions, shells, reports, boundary } = g.artillery;
  return {
    setup: squad.setup,
    teamSize: g.teamSize,
    tick: g.tick,
    stepTicks: g.stepTicks,
    duration: g.duration,
    phase: g.phase,
    ...(g.close ? { close: g.close } : {}),
    winner: g.winner,
    scores: g.scores,
    players: g.players.map((p) => pose(p.id)),
    sectors: g.sectors,
    ...(g.reports ? { reports: g.reports } : {}),
    ...(g.lampsOut ? { lampsOut: g.lampsOut, barricades: g.barricades } : {}),
    projectiles: g.projectiles,
    grenades: g.grenades,
    smokeClouds: g.smokeClouds,
    charges: g.charges,
    flames: g.flames,
    gas: g.gas,
    weaponDrops: { list: g.weaponDrops.list.map(wireDrop), sequence: g.weaponDrops.sequence },
    mortars: g.mortars,
    reinforcements: g.reinforcements,
    stretchers: g.stretchers,
    emplacements: [...g.emplacements],
    flares: g.flares,
    gunners: g.gunners.map(wireTurn),
    ...(g.mine ? { mine: g.mine } : {}),
    ...(g.job ? { job: g.job } : {}),
    ...(g.moment ? { moment: g.moment } : {}),
    ...(g.flagJobs ? { flagJobs: g.flagJobs } : {}),
    linesCut: g.linesCut,
    sections: g.sections,
    fires: g.fires,
    offensive: g.offensive,
    ...(g.hold ? { hold: g.hold } : {}),
    ...(g.horde ? { horde: g.horde } : {}),
    ...(g.orders ? { orders: g.orders } : {}),
    ...(g.mission ? { mission: { ...g.mission, roles: {}, pace: newPace() } } : {}),
    rainSince: g.rainSince,
    standTo: g.standTo,
    // Capture the flag's flags; the bots' orders stay on the server.
    ctf: g.ctf && { ...g.ctf, roles: {} },
    // A tank's bot plans stay on the server, like a soldier's.
    tanks: { list: g.tanks.list.map(({ bot: _bot, ...tank }) => tank as Tank), shells: g.tanks.shells },
    sidecars: { list: g.sidecars.list },
    artillery: { readyAt, missions, shells, reports, boundary },
    world: g.map.destruction!.revision,
    humans: [...g.humanPlayerIds].sort((a, b) => a - b),
    salutes: squad.salutes,
    rallies: squad.rallies,
    spots: squad.spots,
    looks: squad.looks,
  };
}
