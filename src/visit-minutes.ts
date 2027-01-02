import { HitchMeter } from "./field-reports";

/** The live connection, as src/coop/client.ts ConnectionStats has it. */
export interface Link {
  latencyMs?: number;
  jitterMs: number;
  silentMs: number;
  pageHeld: boolean;
}

/** Shorter ones are told by their number alone. */
const toldMs = 250;
/** The longest frame of a minute, where it stopped the picture for a quarter of a second or more. */
export interface Freeze {
  ms: number;
  /** Seconds of the battle played before it, pauses left out. */
  at: number;
  /** What the game's own frame took of it, and all that the page did meanwhile, where the browser tells. */
  gameMs: number;
  pageMs?: number;
  /** How much of it the page's timers stood still as well. */
  timersMs?: number;
}
/** As the health page shows it (docs/HEALTH.md). */
export function freezeText({ ms, at, gameMs, pageMs, timersMs }: Freeze) {
  const s = (of: number) => `${(of / 1000).toFixed(ms < 1000 ? 2 : 1)} s`,
    more = (name: string, of: number | undefined) => (of === undefined ? "" : `, ${name} ${s(of)}`);
  return `froze ${s(ms)} at ${at} s: game ${s(gameMs)}${more("page", pageMs)}${more("timers", timersMs)}`;
}

const firstMs = 10_000,
  everyMs = 60_000;
/** Snapshots this uneven show the warning (src/coop/hud.ts linkQuality). */
const unevenMs = 80;

/** Sums up each minute of play for the visit (src/visits.ts minuteNumbers). */
export class VisitMinutes {
  private meter = new HitchMeter();
  private from = 0;
  private due = firstMs;
  private link = { ms: 0, late: 0, gap: 0, ping: -1 };
  private workMs = 0;
  private drawMs = 0;
  /** Played since the battle began, before this minute, ms. */
  private before = 0;
  private worstEnd = 0;
  constructor(
    /** `workMs`: what the page itself spent on a frame, on average. `drawMs`: as much of that as went into drawing. `seconds`: how long was played. */
    private send: (n: number[], workMs: number, seconds: number, freeze?: Freeze, drawMs?: number) => void,
    /** Whether anybody has touched the controls since then: a battle left running is nobody's. */
    private touchedSince: (at: number) => boolean,
    private pageTasks?: { between(from: number, to: number): number | undefined; timersStill(from: number, to: number): number },
  ) {}

  begin(now: number) {
    this.due = firstMs;
    this.reset(now);
    this.before = 0;
  }

  frame(ms: number, playing: boolean, now: number, link?: Link, workMs = 0, drawMs = 0) {
    if (!playing) return;
    const { worstMs } = this.meter;
    this.meter.add(ms, { work: workMs, draw: 0 });
    if (this.meter.worstMs > worstMs) this.worstEnd = now;
    this.workMs += workMs;
    this.drawMs += drawMs;
    // A page that stood still says nothing about the connection.
    if (link && !link.pageHeld && ms < 250) {
      this.link.ms += ms;
      if (link.jitterMs > unevenMs) this.link.late += ms;
      if (Number.isFinite(link.silentMs)) this.link.gap = Math.max(this.link.gap, link.silentMs);
      this.link.ping = link.latencyMs ?? this.link.ping;
    }
    if (this.meter.playedMs >= this.due) {
      this.due = everyMs;
      this.close(now);
    }
  }

  /** The battle is over or the page closes: what is left of a minute counts too. */
  end(now: number) {
    if (this.meter.playedMs >= 5000) this.close(now);
    else this.reset(now);
  }

  private close(now: number) {
    const { meter, link } = this;
    if (this.touchedSince(this.from)) {
      const online = link.ms > 0;
      const numbers = [
        (1000 * meter.frames) / meter.playedMs,
        meter.percentile(0.95),
        meter.worstMs,
        meter.hitches.reduce((a, b) => a + b, 0),
        meter.hitches.at(-1)!,
        online ? link.ping : -1,
        online ? (100 * link.late) / link.ms : -1,
        online ? link.gap : -1,
      ];
      const stop = [this.worstEnd - meter.worstMs, this.worstEnd] as const;
      const freeze =
        meter.worstMs >= toldMs
          ? {
              ms: meter.worstMs,
              at: Math.round((this.before + meter.worst.at) / 1000),
              gameMs: meter.worst.work,
              pageMs: this.pageTasks?.between(...stop),
              timersMs: this.pageTasks?.timersStill(...stop),
            }
          : undefined;
      this.send(numbers, this.workMs / meter.frames, meter.playedMs / 1000, freeze, this.drawMs / meter.frames);
    }
    this.reset(now);
  }

  private reset(now: number) {
    this.before += this.meter.playedMs;
    this.meter = new HitchMeter();
    this.workMs = this.drawMs = 0;
    this.link = { ms: 0, late: 0, gap: 0, ping: -1 };
    this.from = now;
  }
}
