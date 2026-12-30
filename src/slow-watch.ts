// Notices a battle that runs at about 5 frames a second, where a browser may be
// drawing without the graphics chip. What the player is told is fetched only
// then (src/slow-help.ts), as next to nobody needs it.
export const slowWatchRules = {
  /** The first of a battle says nothing: it still settles, and the picture may yet go coarser (src/engine/render/dynamic-resolution.ts). */
  settleMs: 10_000,
  spellMs: 15_000,
  /** Fewer frames a second than this over a whole spell. */
  belowFps: 8,
  /** A longer frame than this is a page put aside, not a slow one. */
  asideMs: 1500,
};

/** The pause page's part of it, once there is something to say. */
export const slowBattle = { html: "" };

export class SlowWatch {
  private settled = 0;
  private spell = 0;
  private frames = 0;
  private told = false;
  /** One frame of a battle being played. True once, when it has been that slow. */
  frame(ms: number) {
    if (this.told || !(ms > 0) || ms > slowWatchRules.asideMs) return false;
    if (this.settled < slowWatchRules.settleMs) {
      this.settled += ms;
      return false;
    }
    this.spell += ms;
    this.frames++;
    if (this.spell < slowWatchRules.spellMs) return false;
    this.told = (1000 * this.frames) / this.spell < slowWatchRules.belowFps;
    this.spell = this.frames = 0;
    return this.told;
  }
}
