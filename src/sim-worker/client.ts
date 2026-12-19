// The page's side of a solo battle simulated in a worker (?simworker): it
// starts the worker's battle, sends each frame's inputs, and keeps the
// results until the frame loop applies them (main.ts).
import type { Command } from "../command";
import type { PageMessage, SimBattle, SimInput, SimResult, WorkerMessage } from "./protocol";
import type { Snapshot } from "../coop/protocol";
import type { LocalSoldierSnapshot } from "../coop/soldier-snapshot";
import { applyCoopDestruction, applyCoopSnapshot } from "../coop/client";
import type { Event } from "../sim-types";
import type { Game } from "../simulation";
import { SimPlayout } from "./playout";

/** How long the worker may stay silent before the page gives up on it. */
export const workerQuietMs = { start: 30_000, ticks: 15_000 };

export class SimWorkerClient {
  private readonly worker: Worker;
  private readonly results: SimResult[] = [];
  private inputs: SimInput[] = [];
  private ready?: (value: { snapshot: Snapshot; local: LocalSoldierSnapshot } | string) => void;
  /** Ticks sent and not yet come back. */
  inFlight = 0;
  failed?: string;
  /** When the worker last answered, or ticks last went out to an idle worker (performance.now()). */
  private heardAt = 0;
  /** The screen's place between the ticks that have come back (src/sim-worker/playout.ts). */
  readonly playout = new SimPlayout();
  constructor() {
    this.worker = new Worker(new URL("./sim.worker.ts", import.meta.url), { type: "module" });
    this.worker.onmessage = (e: MessageEvent<WorkerMessage>) => {
      const message = e.data;
      this.heardAt = performance.now();
      if (message.type === "ready") this.answer(message.ok ? message : message.reason);
      else if (message.type === "result") {
        this.inFlight -= message.events.length;
        this.results.push(message);
      } else {
        this.failed = message.message;
        console.error("Simulation worker:", message.message);
      }
    };
    this.worker.onerror = (e) => {
      this.failed = e.message || "the worker stopped";
      this.answer(this.failed);
    };
  }
  /** The battle's starting state, or why the worker can't run it. */
  start(battle: SimBattle): Promise<{ snapshot: Snapshot; local: LocalSoldierSnapshot } | string> {
    this.results.length = 0;
    this.inputs = [];
    this.inFlight = 0;
    this.failed = undefined;
    this.heardAt = performance.now();
    this.playout.reset();
    this.post({ type: "start", battle });
    return new Promise((resolve) => (this.ready = resolve));
  }
  private answer(value: { snapshot: Snapshot; local: LocalSoldierSnapshot } | string) {
    const ready = this.ready;
    this.ready = undefined;
    ready?.(value);
  }
  /** One tick's input, sent with the frame's others by flush(). */
  input(command: Command, bot: boolean) {
    this.inputs.push(bot ? { command, bot } : { command });
  }
  flush() {
    if (!this.inputs.length) return;
    if (!this.inFlight) this.heardAt = performance.now();
    this.inFlight += this.inputs.length;
    this.post({ type: "step", inputs: this.inputs });
    this.inputs = [];
  }
  send(message: Exclude<PageMessage, { type: "start" | "step" }>) {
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
    const quiet = now - this.heardAt;
    // Building the battle (map, navigation) takes seconds on a slow machine, and a starved CI runner once
    // went 6 s between batches (2026-12-19): only a worker silent far longer than that has given out.
    if (this.ready && quiet > workerQuietMs.start) return `no battle after ${Math.round(quiet)} ms`;
    if (!this.ready && this.inFlight > 0 && quiet > workerQuietMs.ticks) return `no ticks back for ${Math.round(quiet)} ms`;
    return undefined;
  }
  take(): SimResult[] {
    return this.results.splice(0);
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
export function applySimResult(game: Game, result: { snapshot: Snapshot; local: LocalSoldierSnapshot; events?: Event[][] }): Event[] {
  const events = result.events?.flat() ?? [];
  applyCoopSnapshot(game, result.snapshot, result.local);
  const changes = events.flatMap((e) => (e.type === "destruction" ? [e.change] : []));
  if (!applyCoopDestruction(game, changes) || game.map.destruction!.revision !== result.snapshot.world)
    throw Error(`Simulation worker's world is at ${result.snapshot.world}, the page's at ${game.map.destruction!.revision}`);
  game.events = events;
  return events;
}
