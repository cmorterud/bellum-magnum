// Holding a telescopic sight on a man: the slow wander of a rifle held by
// living arms, how much stance and a rest quiet it, and holding the breath.
//
// This works on the page's own look input, like the mouse: each frame the
// change in the wander is added to the yaw and pitch the page sends, and the
// player leans against it with the mouse. The simulation, the server and the
// co-op protocol see only the look they always did, so a shot flies where the
// crosshair is, solo or online. Bots never come here; their aim error is
// their own (src/bot-settings.ts).

/** How the rifle is held this frame. */
export type SteadyStance = "standing" | "crouched" | "rested" | "prone";

export const steadyRules = {
  /** The wander's reach standing in the open, in radians (0.006 ≈ 60 cm at 100 m). */
  sway: 0.006,
  /** Each stance's share of that. A rest is a parapet, sill or sandbag under the fore-end. */
  stance: { standing: 1, crouched: 0.62, rested: 0.3, prone: 0.22 } as Record<SteadyStance, number>,
  /** Walking in the sights. */
  moving: 1.9,
  /** Just shouldered: the sight settles onto the mark over this long. */
  settleSeconds: 0.8,
  settleBoost: 1.7,
  /** The wander after each shot, fading over shotSeconds. */
  shotBoost: 0.9,
  shotSeconds: 0.7,
  /** Badly wounded (at no health), the wander grows by this share. */
  wounded: 0.6,
  /** Holding the breath: the wander falls to this share within inhaleSeconds. */
  held: 0.12,
  inhaleSeconds: 0.35,
  /** A full breath lasts this long; then the arms shake until it is let go. */
  holdSeconds: 4.5,
  /** Lungs refill at this share a second; a new breath needs refillNeeded. */
  refill: 0.32,
  refillNeeded: 0.4,
  /** Past the breath, the wander climbs to this share with a fast tremor. */
  strained: 1.7,
  /** How fast the wander's reach follows its target, per second. */
  ease: 6,
};

export interface SteadyInput {
  /** In the sights of a scoped rifle (src/player-view.ts sighted). */
  scoped: boolean;
  stance: SteadyStance;
  moving: boolean;
  /** The hold-breath key. */
  hold: boolean;
  /** Seconds since the last shot. */
  sinceShot: number;
  /** 0 healthy to 1 at death's door. */
  wound: number;
}

export type BreathCue = "inhale" | "exhale" | "gasp";

export interface SteadyFrame {
  /** Add these to the look this frame. */
  yaw: number;
  pitch: number;
  /** Breath sounds to play now. */
  cue?: BreathCue;
}

/** One soldier's hold on his rifle, kept by the page. */
export class ScopeSteady {
  /** Seconds since the sight came up (drives the wander's phase). */
  private time = 0;
  private scopedFor = 0;
  /** The wander's current reach, eased toward its target. */
  reach = 0;
  /** Lungs: 1 full, 0 spent. */
  breath = 1;
  /** Holding the breath now, and for how long. */
  holding = false;
  heldFor = 0;
  /** Waiting for the hold key to be let go after a spent breath. */
  private winded = false;
  private offset = { yaw: 0, pitch: 0 };

  reset() {
    this.time = this.scopedFor = this.reach = this.heldFor = 0;
    this.breath = 1;
    this.holding = this.winded = false;
    this.offset = { yaw: 0, pitch: 0 };
  }

  /** 0 loose, 1 at the steadiest of a held breath (for the sight overlay). */
  get steadiness() {
    return this.holding ? Math.min(1, this.heldFor / steadyRules.inhaleSeconds) * (this.strain > 0 ? 1 - this.strain : 1) : 0;
  }

  /** 0 until the breath runs out, then up to 1 as the arms shake. */
  get strain() {
    return this.holding ? Math.max(0, Math.min(1, (this.heldFor - steadyRules.holdSeconds) / 1.2)) : 0;
  }

  step(dt: number, input: SteadyInput): SteadyFrame {
    const r = steadyRules;
    dt = Math.max(0, Math.min(0.1, dt));
    let cue: BreathCue | undefined;
    if (!input.scoped) {
      // Off the sights: the next look starts fresh, and the lungs refill.
      if (this.holding) cue = "exhale";
      this.holding = false;
      this.heldFor = this.scopedFor = this.reach = 0;
      this.offset = { yaw: 0, pitch: 0 };
      this.breath = Math.min(1, this.breath + r.refill * dt);
      if (!input.hold) this.winded = false;
      return { yaw: 0, pitch: 0, cue };
    }
    this.time += dt;
    this.scopedFor += dt;
    // The breath: take one on a fresh press with enough air, hold it until
    // let go; past the hold the arms shake, and a spent breath is let out.
    if (!input.hold) this.winded = false;
    if (this.holding) {
      this.heldFor += dt;
      this.breath = Math.max(0, 1 - this.heldFor / r.holdSeconds);
      if (!input.hold) {
        this.holding = false;
        cue = this.heldFor > r.holdSeconds ? "gasp" : "exhale";
        this.heldFor = 0;
      } else if (this.heldFor > r.holdSeconds + 1.6) {
        this.holding = false;
        this.winded = true;
        this.heldFor = 0;
        this.breath = 0;
        cue = "gasp";
      }
    } else {
      this.breath = Math.min(1, this.breath + r.refill * dt);
      if (input.hold && !this.winded && this.breath >= r.refillNeeded) {
        this.holding = true;
        // A part breath runs out sooner.
        this.heldFor = (1 - this.breath) * r.holdSeconds;
        cue = "inhale";
      }
    }
    const settle = 1 + (r.settleBoost - 1) * Math.max(0, 1 - this.scopedFor / r.settleSeconds);
    const shot = 1 + r.shotBoost * Math.max(0, 1 - input.sinceShot / r.shotSeconds);
    const held = this.holding
      ? this.strain > 0
        ? r.held + (r.strained - r.held) * this.strain
        : 1 + (r.held - 1) * Math.min(1, this.heldFor / r.inhaleSeconds)
      : 1;
    const target =
      r.sway *
      r.stance[input.stance] *
      (input.moving ? r.moving : 1) *
      settle *
      shot *
      held *
      (1 + r.wounded * Math.max(0, Math.min(1, input.wound)));
    this.reach += (target - this.reach) * (1 - Math.exp(-r.ease * dt));
    // A slow figure of eight, two unrelated rhythms so it never quite repeats,
    // a heartbeat's small lift, and a fast tremor once the breath is spent.
    const t = this.time,
      beat = Math.max(0, Math.sin(t * 7.4)) ** 8,
      tremor = this.strain * 0.35;
    const next = {
      yaw: this.reach * (0.72 * Math.sin(t * 1.35) + 0.28 * Math.sin(t * 2.9 + 1.1) + tremor * Math.sin(t * 53 + 0.4)),
      pitch: this.reach * (0.5 * Math.sin(t * 2.7 + 0.5) + 0.22 * Math.sin(t * 0.83 + 2) + 0.12 * beat + tremor * Math.sin(t * 61 + 1.7)),
    };
    const frame = { yaw: next.yaw - this.offset.yaw, pitch: next.pitch - this.offset.pitch, cue };
    this.offset = next;
    return frame;
  }
}
