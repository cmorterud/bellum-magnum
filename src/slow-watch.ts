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
  /** So many slow spells in a row. */
  spells: 1,
};
/** A phone this slow is drawn more plainly from its next battle on (src/basic-computer.ts). */
export const slowPhoneRules: typeof slowWatchRules = { ...slowWatchRules, belowFps: 32, spells: 2 };

/** And one this slow is offered only the lighter battles. Well under 30, which a good phone is held to while it saves its battery. */
export const weakPhoneRules: typeof slowWatchRules = { ...slowPhoneRules, belowFps: 24 };

/** The pause page's part of it, once there is something to say. */
export const slowBattle = { html: "" };

export class SlowWatch {
  private settled = 0;
  private spell = 0;
  private frames = 0;
  private slow = 0;
  private told = false;
  constructor(private rules = slowWatchRules) {}
  /** One frame of a battle being played. True once, when it has been that slow. */
  frame(ms: number) {
    const { rules } = this;
    if (this.told || !(ms > 0) || ms > rules.asideMs) return false;
    if (this.settled < rules.settleMs) {
      this.settled += ms;
      return false;
    }
    this.spell += ms;
    this.frames++;
    if (this.spell < rules.spellMs) return false;
    this.slow = (1000 * this.frames) / this.spell < rules.belowFps ? this.slow + 1 : 0;
    this.told = this.slow >= rules.spells;
    this.spell = this.frames = 0;
    return this.told;
  }
}
