// A profile of one player's side of a live co-op match over the internet:
// frame times (src/engine/render/frame-profile.ts), the game's CPU stages
// (src/engine/battle-performance.ts), every snapshot that arrived and when it was
// drawn, the inputs sent, and once a second the room's own numbers from the
// Worker. Off unless the page has ?netprofile or the player presses F9 in a
// co-op match; nothing here runs for anyone else. The file stays in the
// browser until the player downloads it and chooses to send it. It holds no
// room code, seat token, address or name: only timings, sizes and the
// machine's browser, screen and GPU.
// `npm run profile:net -- <files>` (tools/net-profile.mjs) summarises it.
import type { FrameProfile } from "../engine/render/frame-profile";
import type { CoopSetup, RoomStats, Seat } from "./protocol";

export const netProfileFormat = "sector-control-coop-profile";
export const netProfileVersion = 1;
// A long match still fits in memory and in a message attachment.
export const maxNetProfileMs = 15 * 60 * 1000;

/** What CoopClient reports while a profile is recording. */
export interface NetProbe {
  /** A state packet arrived: its size, server tick and how long JSON.parse took. */
  arrival(
    at: number,
    tick: number,
    bytes: number,
    parseMs: number,
    queued: number,
    delayMs: number,
    jitterMs: number,
    latencyMs: number | undefined,
    server?: RoomStats,
  ): void;
  /** A snapshot reached the screen; applyMs is the game's handling of it. */
  shown(at: number, tick: number, applyMs: number): void;
  /** An input left (bytes > 0) or was held back because the socket was backed up. */
  input(at: number, bytes: number, buffered: number): void;
  mark(label: string): void;
}

export const arrivalColumns = ["t", "tick", "bytes", "parseMs", "gapMs", "queued", "delayMs", "jitterMs", "latencyMs"] as const;
export const shownColumns = ["t", "tick", "applyMs", "waitedMs"] as const;
// Inputs per second, not one row each: 30 a second for a whole match.
export const inputColumns = ["second", "sent", "bytes", "heldBack", "bufferedMax"] as const;

export type NetProfileContext = {
  build: string;
  protocol: number;
  seat: Seat;
  setup: CoopSetup;
  teamSize: number;
  quality: string;
};
export type NetProfileFile = ReturnType<NetProfileRecorder["finish"]>;

const round = (value: number, places = 2) => {
  const k = 10 ** places;
  return Math.round(value * k) / k;
};

export class NetProfileRecorder implements NetProbe {
  private arrivals: number[][] = [];
  private shownRows: number[][] = [];
  private inputs: number[][] = [];
  private server: (RoomStats & { t: number })[] = [];
  private marks: { t: number; label: string }[] = [];
  private arrivedAt = new Map<number, number>();
  private lastArrival?: number;
  private startedAt = 0;
  private startedWall = "";
  recording = false;

  constructor(
    private frames: Pick<FrameProfile, "start" | "stop" | "mark" | "info"> | undefined,
    private clock: () => number = () => performance.now(),
  ) {}

  start() {
    this.arrivals = [];
    this.shownRows = [];
    this.inputs = [];
    this.server = [];
    this.marks = [];
    this.arrivedAt.clear();
    this.lastArrival = undefined;
    this.startedAt = this.clock();
    this.startedWall = new Date().toISOString();
    this.frames?.start();
    this.recording = true;
  }

  get elapsedMs() {
    return this.recording ? this.clock() - this.startedAt : 0;
  }

  arrival(
    at: number,
    tick: number,
    bytes: number,
    parseMs: number,
    queued: number,
    delayMs: number,
    jitterMs: number,
    latencyMs: number | undefined,
    server?: RoomStats,
  ) {
    if (!this.recording) return;
    const gap = this.lastArrival === undefined ? 0 : at - this.lastArrival;
    this.lastArrival = at;
    this.arrivals.push([
      round(at - this.startedAt, 1),
      tick,
      bytes,
      round(parseMs),
      round(gap, 1),
      queued,
      round(delayMs, 1),
      round(jitterMs, 1),
      latencyMs === undefined ? -1 : round(latencyMs, 1),
    ]);
    this.arrivedAt.set(tick, at);
    if (this.arrivedAt.size > 64) this.arrivedAt.delete(this.arrivedAt.keys().next().value!);
    if (server) this.server.push({ t: round(at - this.startedAt, 1), ...server });
  }

  shown(at: number, tick: number, applyMs: number) {
    if (!this.recording) return;
    const arrived = this.arrivedAt.get(tick);
    this.shownRows.push([round(at - this.startedAt, 1), tick, round(applyMs), arrived === undefined ? -1 : round(at - arrived, 1)]);
  }

  input(at: number, bytes: number, buffered: number) {
    if (!this.recording) return;
    const second = Math.floor((at - this.startedAt) / 1000);
    let row = this.inputs.at(-1);
    if (!row || row[0] !== second) this.inputs.push((row = [second, 0, 0, 0, 0]));
    if (bytes > 0) {
      row[1]++;
      row[2] += bytes;
    } else row[3]++;
    row[4] = Math.max(row[4], buffered);
  }

  mark(label: string) {
    if (!this.recording) return;
    this.marks.push({ t: round(this.clock() - this.startedAt, 1), label });
    this.frames?.mark(label);
  }

  finish(context: NetProfileContext, perf: unknown) {
    this.recording = false;
    const frames = this.frames?.stop();
    const nav = navigator as Navigator & {
      deviceMemory?: number;
      connection?: { effectiveType?: string; rtt?: number; downlink?: number; type?: string };
    };
    let webgl: unknown;
    try {
      webgl = this.frames?.info();
    } catch {
      webgl = undefined;
    }
    return {
      format: netProfileFormat,
      version: netProfileVersion,
      role: context.seat === 0 ? ("host" as const) : ("guest" as const),
      ...context,
      startedAt: this.startedWall,
      seconds: round((this.clock() - this.startedAt) / 1000, 1),
      machine: {
        userAgent: nav.userAgent,
        cores: nav.hardwareConcurrency,
        memoryGB: nav.deviceMemory,
        connection: nav.connection
          ? {
              type: nav.connection.type,
              effectiveType: nav.connection.effectiveType,
              rttMs: nav.connection.rtt,
              downlinkMbps: nav.connection.downlink,
            }
          : undefined,
        screen: typeof screen === "undefined" ? undefined : [screen.width, screen.height],
        webgl,
      },
      frames: frames
        ? {
            columns: frames.columns,
            rows: frames.rows.map((row) => row.map((v, i) => (i === 0 ? round(v - this.startedAt, 1) : round(v)))),
            shaders: frames.shaders.length,
          }
        : undefined,
      perf,
      arrivals: { columns: arrivalColumns, rows: this.arrivals },
      shown: { columns: shownColumns, rows: this.shownRows },
      inputs: { columns: inputColumns, rows: this.inputs },
      server: this.server,
      marks: this.marks,
    };
  }
}

export function netProfileName(file: Pick<NetProfileFile, "role" | "setup" | "startedAt">) {
  const stamp = file.startedAt.slice(0, 16).replace(/[-:]/g, "").replace("T", "-");
  return `sector-control-coop-${file.role}-${file.setup.map}-${stamp}.json`;
}

/** Hands the file to the browser's downloads, gzipped where the browser can. */
export async function downloadNetProfile(file: NetProfileFile) {
  let blob = new Blob([JSON.stringify(file)], { type: "application/json" });
  let name = netProfileName(file);
  if (typeof CompressionStream === "function") {
    try {
      blob = await new Response(blob.stream().pipeThrough(new CompressionStream("gzip"))).blob();
      name += ".gz";
    } catch {
      /* The plain JSON downloads instead. */
    }
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  return name;
}
