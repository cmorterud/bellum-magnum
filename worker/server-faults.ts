import type { FieldReportsEnv } from "./field-reports";
import { tellWatch, type Later } from "./trouble";
import { scrub, scrubStack } from "../src/field-reports";

// What went wrong on the server, kept three months beside the players' field
// reports (dataset field_reports, index "server"). Cloudflare's own logs hold
// the same errors for days only. tools/field-reports.mjs lists them and
// tools/error-alerts.mjs opens an issue about new ones.
export interface FaultsEnv extends FieldReportsEnv {
  // The commit this Worker was deployed from (ci.yml publish).
  BUILD?: string;
}

/** Keeps one server error. Never throws. Blob and double order as an error report's (worker/field-reports.ts dataPoint). */
export function keepFault(
  env: FaultsEnv,
  where: string,
  error: unknown,
  room: { map?: string; tick?: number } = {},
  later: Later = () => {},
) {
  try {
    const err = error instanceof Error ? error : undefined;
    const message = scrub(`[${where}] ${err ? `${err.name}: ${err.message}` : String(error)}`, 300);
    const stack = scrubStack(err?.stack);
    const at = stack.match(/([^\s(@]+:\d+:\d+)/)?.[1] ?? "";
    env.FIELD_REPORTS?.writeDataPoint({
      indexes: ["server"],
      blobs: ["server", env.BUILD ?? "", "server", room.map ?? "", "", "", "", "", "", "", message, at.slice(0, 160), stack],
      doubles: [0, 0, 0, 0, 0, room.tick ?? 0, 1],
    });
    tellWatch(
      env,
      { kind: "server", message, location: at.slice(0, 160), stack, map: room.map ?? "", browser: "", build: env.BUILD ?? "" },
      later,
    );
  } catch {
    /* a lost report is fine */
  }
}

const mostKept = 20;
const fighting = "fighting";
type Fighting = { map: string; since: number };

/**
 * One room's errors, each kept once. A room that runs out of memory or time is
 * ended by Cloudflare before it can say anything, so a note in its storage says
 * that a battle is on; a room that wakes and finds one was cut short.
 */
export class RoomFaults {
  private kept = new Set<string>();
  private on = false;
  private looked = false;
  constructor(
    private env: FaultsEnv,
    private storage: Pick<DurableObjectStorage, "get" | "put" | "delete">,
    private later?: Later,
  ) {}

  keep(where: string, error: unknown, room?: { map?: string; tick?: number }) {
    const key = `${where}: ${String(error).slice(0, 120)}`;
    if (this.kept.has(key) || this.kept.size >= mostKept) return;
    this.kept.add(key);
    keepFault(this.env, where, error, room, this.later);
  }

  battleBegins(map: string, now = Date.now()) {
    this.on = true;
    this.quietly(() => this.storage.put(fighting, { map, since: now } satisfies Fighting));
  }

  battleEnds() {
    if (!this.on) return;
    this.on = false;
    this.quietly(() => this.storage.delete(fighting));
  }

  /** The room's first visitor since it woke: was it cut short last time? */
  async lookBack() {
    if (this.looked) return;
    this.looked = true;
    try {
      const last = await this.storage.get<Fighting>(fighting);
      // A battle that began while the storage was read is this one's own.
      if (!last || this.on) return;
      await this.storage.delete(fighting);
      this.keep("room", "The room stopped in the middle of a battle", { map: last.map });
    } catch {
      /* the room goes on without it */
    }
  }

  private quietly(run: () => Promise<unknown>) {
    try {
      run().catch(() => undefined);
    } catch {
      /* storage refused */
    }
  }
}
