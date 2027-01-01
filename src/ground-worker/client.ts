// The page's side of the ground worker: it keeps the worker's copy of the
// battlefield up with every shell, asks for the patches the renderer wants
// reshaped, and holds the finished ones until the frame loop takes them.
// Until the worker is `live`, and for good once it is `lost`, the page
// reshapes its own ground as before (flushTerrainWork, src/render/destruction.ts).
import type { CraterSoil } from "../crater-marks";
import type { Crater } from "../destruction";
import { groundCuts, groundMap, groundRevision, type GroundEdit, type GroundPatch } from "../ground-work";
import type { MapDefinition } from "../map";
import type { GroundAnswer, GroundRequest } from "./protocol";

/**
 * Patches asked for at once: one being shaped and one waiting, so the worker
 * never idles for a frame and the rest can still be reordered as the player moves.
 */
export const groundInFlight = 2;
/** A patch takes milliseconds; a worker silent this long has died without saying so. */
export const groundQuietMs = 10_000;
/** The most that counts as its silence between two looks at it, ms. */
const longestLookMs = 1000;

type GroundPort = Pick<Worker, "onmessage" | "onerror" | "terminate"> & { postMessage(message: GroundRequest): void };
const startWorker = (): GroundPort => new Worker(new URL("./ground.worker.ts", import.meta.url), { type: "module" });

export class GroundWorker {
  private port?: GroundPort;
  private battlefield = 0;
  private ready = false;
  private tickets = 0;
  private asked = new Map<string, { ticket: number; at: number }>();
  private done: GroundPatch[] = [];
  /** When the page last looked whether the worker is well. */
  private lookedAt: number;
  /** The terrainRevision the worker's copy has reached. */
  private revision = 0;
  /** Patches whose shape stands but that a new crater has thrown earth over. */
  readonly repaint = new Set<string>();
  constructor(
    start: () => GroundPort = startWorker,
    private now = () => performance.now(),
  ) {
    this.lookedAt = now();
    try {
      const port = (this.port = start());
      port.onmessage = (e: MessageEvent<GroundAnswer>) => this.hear(e.data);
      port.onerror = (e) => this.lose(e.message || "the worker stopped");
    } catch (error) {
      this.lose(String(error));
    }
  }
  /** The worker has its copy of the battlefield and answers. */
  get live() {
    return this.ready;
  }
  get lost() {
    return !this.port;
  }
  /** Hands over a battlefield; anything still asked for of the last one is dropped. */
  begin(map: MapDefinition, soil: CraterSoil) {
    this.ready = false;
    this.asked.clear();
    this.done = [];
    this.repaint.clear();
    this.revision = groundRevision(map);
    this.post({ type: "map", battlefield: ++this.battlefield, map: groundMap(map, soil), cuts: groundCuts(map) });
  }
  /** Every change to the battlefield, in order. */
  change({ terrain, patches, swings }: GroundEdit) {
    if (terrain.length) this.revision++;
    if (terrain.length || patches.length || swings?.length) this.post({ type: "change", change: { terrain, patches, swings } });
  }
  get free() {
    return groundInFlight - this.asked.size;
  }
  asking(key: string) {
    return this.asked.has(key);
  }
  ask(key: string, map: MapDefinition, craters?: readonly Crater[]) {
    // Cuts the worker was not told of (none are known): it starts over from all of them.
    const revision = groundRevision(map);
    if (revision !== this.revision) {
      this.revision = revision;
      this.post({ type: "cuts", cuts: groundCuts(map) });
    }
    const ticket = ++this.tickets;
    this.asked.set(key, { ticket, at: this.now() });
    this.post({ type: "shape", ticket, key, craters });
  }
  /** The patch has changed since it was asked for: what comes back is out of date. */
  forget(key: string) {
    this.asked.delete(key);
    this.done = this.done.filter((patch) => patch.key !== key);
  }
  /** The next finished patch. */
  take(): GroundPatch | undefined {
    return this.done.shift();
  }
  /** Gives up on a worker that has stopped answering. */
  check() {
    const now = this.now(),
      // While the page itself stood still (a laptop that slept) the answers wait unread, and its next frame
      // can come before them: that says nothing about the worker. Given up on without need, it left the page
      // to shape the ground for the rest of the battle, and to keep 100 to 240 MB for it (January 2027).
      unseen = Math.max(0, now - this.lookedAt - longestLookMs);
    this.lookedAt = now;
    for (const asked of this.asked.values()) {
      asked.at = Math.min(now, asked.at + unseen);
      if (now - asked.at > groundQuietMs) return this.lose("the worker went quiet");
    }
  }
  private hear(answer: GroundAnswer) {
    if (answer.type === "ready") {
      if (answer.battlefield === this.battlefield && this.port) this.ready = true;
      return;
    }
    const { key } = answer.patch;
    if (this.asked.get(key)?.ticket !== answer.ticket) return;
    this.asked.delete(key);
    this.done.push(answer.patch);
  }
  private post(message: GroundRequest) {
    this.port?.postMessage(message);
  }
  private lose(reason: string) {
    if (this.port) console.warn("Ground worker lost, the page reshapes the ground itself:", reason);
    this.port?.terminate();
    this.port = undefined;
    this.ready = false;
    this.asked.clear();
    this.done = [];
  }
}
