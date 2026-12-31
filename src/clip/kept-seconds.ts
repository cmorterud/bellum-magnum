// The last seconds of a battle, kept encoded in memory, and the best moment
// cut from them before they are gone. Times are the clip's own, in seconds:
// they stand still while the battle is paused, so a clip has no gaps.

/** How long the recording reaches back; the longest clip, and what a whole picture may cost it. */
export const keepRules = { back: 24, longest: 15, keyEvery: 2 };

export interface Piece {
  /** When it begins, s, and how long it lasts. */
  at: number;
  lasts: number;
  /** A picture that needs none before it. Sound always stands alone. */
  whole: boolean;
}

export class KeptSeconds<T extends Piece> {
  private kept: T[] = [];
  constructor(private readonly back = keepRules.back) {}
  add(piece: T) {
    this.kept.push(piece);
    const oldest = piece.at - this.back;
    // In one cut of some seconds, so that the list isn't moved along for every picture.
    if (this.kept[0].at < oldest - 4)
      this.kept.splice(
        0,
        this.kept.findIndex((p) => p.at >= oldest),
      );
  }
  get end() {
    const last = this.kept.at(-1);
    return last ? last.at + last.lasts : 0;
  }
  /** Everything from `from` to `to`, begun at the last whole picture before it. */
  cut(from: number, to = Infinity): T[] {
    let first = this.kept.length - 1;
    while (first >= 0 && !(this.kept[first].whole && this.kept[first].at <= from)) first--;
    // Older than what is left: from the first whole picture there is.
    if (first < 0) first = this.kept.findIndex((p) => p.whole);
    return first < 0 ? [] : this.kept.slice(first).filter((p) => p.at < to);
  }
  clear() {
    this.kept = [];
  }
}

export interface Moment {
  from: number;
  to: number;
  kills: number;
  /** From the first of them to the last, s. */
  within: number;
}
export const momentRules = { within: 12, atLeast: 2, before: 3, after: 2 };

/** Watches the player's kills for the best run of them in a dozen seconds. */
export class BestMoment {
  best?: Moment;
  private kills: number[] = [];
  private waiting?: Moment;
  reset() {
    this.best = this.waiting = undefined;
    this.kills = [];
  }
  kill(at: number) {
    this.kills = [...this.kills.filter((k) => at - k <= momentRules.within), at];
    const count = this.kills.length;
    if (count < momentRules.atLeast || count <= (this.waiting ?? this.best)?.kills!) return;
    const from = Math.max(this.kills[0] - momentRules.before, at + momentRules.after - keepRules.longest, 0);
    this.waiting = { from, to: at + momentRules.after, kills: count, within: at - this.kills[0] };
  }
  /** The moment to put aside, once its last seconds are recorded or when nothing more will be. */
  due(now: number, last = false): Moment | undefined {
    const moment = this.waiting;
    if (!moment || (now < moment.to && !last)) return;
    this.waiting = undefined;
    return (this.best = moment);
  }
}

/**
 * Whether a battle runs well enough to be recorded. Its opening is not judged;
 * then, before anything is recorded, it is watched for a while. Only one that
 * keeps to a full 60 frames a second is recorded, and no longer than it does.
 */
export const roomRules = { openingS: 10, spellS: 10, recordingSpellS: 4, toBeginFps: 57, toGoOnFps: 55, asideMs: 1000 };
export class RoomToRecord {
  private seconds = 0;
  private frames = 0;
  state: "opening" | "watching" | "recording" | "none" = "opening";
  /** One frame of a battle being played; says whether to record it. */
  frame(ms: number) {
    // A page put aside is not a slow one.
    if (this.state === "none" || !(ms > 0) || ms > roomRules.asideMs) return this.state === "recording";
    this.seconds += ms / 1000;
    this.frames++;
    const { state } = this,
      spell = state === "opening" ? roomRules.openingS : state === "watching" ? roomRules.spellS : roomRules.recordingSpellS;
    if (this.seconds >= spell) {
      const fps = this.frames / this.seconds;
      if (state === "opening") this.state = "watching";
      else this.state = fps >= (state === "watching" ? roomRules.toBeginFps : roomRules.toGoOnFps) ? "recording" : "none";
      this.seconds = this.frames = 0;
    }
    return this.state === "recording";
  }
}
