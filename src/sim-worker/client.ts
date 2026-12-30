// The page's side of a solo battle simulated in a worker (?simworker): it
// starts the worker's battle, sends each frame's inputs, and keeps the
// results until the frame loop applies them (src/app/solo-worker.ts).
import type { Command } from "../command";
import type { PageMessage, SimBattle, SimInput, SimResult, WorkerMessage } from "./protocol";
import type { Snapshot } from "../coop/protocol";
import type { LocalSoldierSnapshot, SoldierSnapshot } from "../coop/soldier-snapshot";
import type { StepTicks } from "../engine/tick";
import { applyCoopDestruction, applyCoopSnapshot, applyHalfTick, type HeldSoldier } from "../coop/client";
import type { Event } from "../sim-types";
import type { Game } from "../simulation";
import { SoldierUnpacker } from "./packed-soldiers";
import { SimPlayout } from "./playout";

/** How long the worker may stay silent before the page gives up on it. */
export const workerQuietMs = {
  start: 30_000,
  // Once it says it is building the battle, which it can't interrupt to answer again. A slow Windows
  // machine took over 30 s (2026-12-27), and starting over on the page only makes that player wait longer.
  build: 120_000,
  ticks: 15_000,
};
/** The most that counts as the worker's silence between two looks at it, ms. */
const longestLookMs = 1000;

export class SimWorkerClient {
  private readonly worker: Worker;
  private readonly results: SimResult[] = [];
  private inputs: SimInput[] = [];
  private ready?: (value: { snapshot: Snapshot; local: LocalSoldierSnapshot } | string) => void;
  /** Steps sent and not yet come back. */
  inFlight = 0;
  /** Milliseconds the worker has spent on the battle so far. */
  spentMs = 0;
  /** How far each input steps the battle. */
  stepTicks: StepTicks = 1;
  failed?: string;
  /** When the worker last answered, or ticks last went out to an idle worker (performance.now()). */
  private heardAt = 0;
  /** When the page last looked whether the worker is well. */
  private lookedAt = 0;
  /** The worker has the battle in hand and is building it. */
  private building = false;
  private soldiers = new SoldierUnpacker();
  /** The screen's place between the ticks that have come back (src/sim-worker/playout.ts). */
  playout = new SimPlayout();
  constructor() {
    this.worker = new Worker(new URL("./sim.worker.ts", import.meta.url), { type: "module" });
    this.worker.onmessage = (e: MessageEvent<WorkerMessage>) => {
      const message = e.data;
      this.heardAt = performance.now();
      if (message.type === "building") this.building = true;
      else if (message.type === "ready") this.answer(message.ok ? message : message.reason);
      else if (message.type === "result") {
        // The last of a battle already left behind.
        if (this.ready) return;
        this.inFlight -= message.events.length;
        this.spentMs += message.ms;
        const { snapshot } = message;
        this.results.push({ ...message, snapshot: snapshot && { ...snapshot, players: this.soldiers.unpack(snapshot.players) } });
        this.playout.arrive(message.tick);
      } else if (message.type === "error") {
        this.failed = message.message;
        console.error("Simulation worker:", message.message);
      }
    };
    this.worker.onerror = (e) => {
      this.failed = e.message || "the worker stopped";
      this.answer(this.failed);
    };
  }
  /** Lets the worker lay out the battlefield ahead of start(). */
  prepare(map: SimBattle["map"], mode: SimBattle["mode"], trials?: SimBattle["trials"]) {
    this.post({ type: "prepare", map, mode, trials });
  }
  /** The battle's starting state, or why the worker can't run it. */
  start(battle: SimBattle): Promise<{ snapshot: Snapshot; local: LocalSoldierSnapshot } | string> {
    this.results.length = 0;
    this.inputs = [];
    this.inFlight = 0;
    this.failed = undefined;
    this.building = false;
    this.soldiers = new SoldierUnpacker();
    this.heardAt = this.lookedAt = performance.now();
    this.stepTicks = battle.stepTicks;
    this.playout = new SimPlayout(battle.stepTicks);
    this.post({ type: "start", battle });
    return new Promise((resolve) => (this.ready = resolve));
  }
  private answer(value: { snapshot: Snapshot; local: LocalSoldierSnapshot } | string) {
    const ready = this.ready;
    this.ready = undefined;
    ready?.(value);
  }
  /** One step's input, sent with the frame's others by flush(). */
  input(command: Command, bot: boolean, walks = false, screen?: number) {
    this.inputs.push({ command, ...(bot ? { bot } : walks ? { walks } : {}), ...(screen === undefined ? {} : { screen }) });
  }
  flush() {
    if (!this.inputs.length) return;
    if (!this.inFlight) this.heardAt = performance.now();
    this.inFlight += this.inputs.length;
    this.post({ type: "step", inputs: this.inputs });
    this.inputs = [];
  }
  send(message: Exclude<PageMessage, { type: "prepare" | "survey" | "start" | "step" }>) {
    // After the inputs already given, so it lands between the same ticks it would on the page.
    this.flush();
    this.post(message);
  }
  /**
   * Why this worker can't be relied on any more, if it can't: it failed, or
   * it has sat on ticks (or on the start) for longer than any batch takes.
   */
  trouble(now: number): string | undefined {
    if (this.failed) return this.failed;
    // While the page itself stood still (a laptop that slept, a graphics chip's long work) the answers wait
    // unread, and its next frame can come before them: that says nothing about the worker.
    const unseen = now - this.lookedAt - longestLookMs;
    if (unseen > 0) this.heardAt = Math.min(now, this.heardAt + unseen);
    this.lookedAt = now;
    const quiet = now - this.heardAt;
    // A starved CI runner once went 6 s between batches (2026-12-19): only a worker silent far longer than
    // that has given out.
    if (this.ready && quiet > (this.building ? workerQuietMs.build : workerQuietMs.start)) return `no battle after ${Math.round(quiet)} ms`;
    if (!this.ready && this.inFlight > 0 && quiet > workerQuietMs.ticks) return `no ticks back for ${Math.round(quiet)} ms`;
    return undefined;
  }
  /**
   * The next batch the screen has come to (or, where the battle's clock stands
   * still, any that came back). shown: the tick the page's copy is at.
   */
  next(shown: number): SimResult | undefined {
    const first = this.results[0];
    return first && (first.tick <= shown || this.playout.shown > shown) ? this.results.shift() : undefined;
  }
  dispose() {
    this.worker.terminate();
  }
  private post(message: PageMessage) {
    this.worker.postMessage(message);
  }
}

/**
 * Brings the page's copy of the battle up to a batch from the worker: its
 * state, and the craters, cut wire and fallen buildings in the order the
 * worker made them. Returns the batch's events in tick order.
 */
export function applySimResult(game: Game, result: Pick<SimResult, "snapshot" | "half" | "local"> & Partial<SimResult>): Event[] {
  const events = result.events?.flat() ?? [],
    { snapshot, half, local } = result,
    world = result.world ?? snapshot!.world;
  if (snapshot) applyCoopSnapshot(game, snapshot, local);
  if (half) {
    const { soldiers, poses, ...state } = half,
      held = new Set(game.players.keys()),
      players: (SoldierSnapshot | HeldSoldier)[] = Array.from(held, (id) => {
        const [x, y, z, yaw] = poses.subarray(id * 4);
        return { id, x, y, z, yaw };
      });
    for (const soldier of soldiers) {
      held.delete(soldier.id);
      players[soldier.id] = soldier;
    }
    applyHalfTick(game, state, players, held, local);
  }
  const changes = events.flatMap((e) => (e.type === "destruction" ? [e.change] : []));
  if (!applyCoopDestruction(game, changes) || game.map.destruction!.revision !== world)
    throw Error(`Simulation worker's world is at ${world}, the page's at ${game.map.destruction!.revision}`);
  game.events = events;
  return events;
}
