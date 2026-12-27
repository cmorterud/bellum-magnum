// The nearest danger is the clearest thing a player hears. Each sound is
// judged for what it warns him of (dangerOf); a dangerous one is played a
// little louder and, while it sounds, the rest of the battle drops back
// behind it. Two paths run side by side to the battle's mix: the sounds that
// matter now go straight in, everything else goes through `rest` (and its
// echo through `restEcho`), which is what drops.
import type { SoundCue, SoundKind } from "./battlefield";

export const focusRules = {
  // An enemy's shot is wholly dangerous this near (m), and not at all by the
  // second distance, unless his rounds have just passed close by.
  shot: [30, 70],
  // An enemy's footsteps.
  steps: [8, 18],
  // Where an incoming shell will land.
  shell: [14, 34],
  // How far the rest drops, as a share of its level, at full danger.
  drop: { shot: 0.5, steps: 0.4, shell: 0.4, crack: 0.45 },
  // How much louder the danger itself is played.
  lift: { shot: 1.25, steps: 2.6, shell: 1.5, crack: 1.15 },
  // Seconds the drop holds, and how fast it comes and goes.
  hold: { shot: 0.2, steps: 0.24, shell: 0.3, crack: 0.12 },
  attack: 0.012,
  release: 0.3,
  // Comrades' fire and footsteps, against the same sound from an enemy.
  friendShot: 0.72,
  friendSteps: 0.6,
  // The player's own boots, which would otherwise hide a man coming up on him.
  ownSteps: 0.75,
  // A burst nearer than this is never pushed back.
  burst: 45,
};
type Warning = keyof typeof focusRules.drop;
export const shotKinds = new Set<SoundKind>(["rifle", "serviceRifle", "machineGun", "pistol", "heavyGun"]);
export const stepKinds = new Set<SoundKind>(["mud", "wood", "concrete", "leaves", "splash", "sludge"]);
const burstKinds = new Set<SoundKind>(["artillery", "grenade", "gasShell"]);
const fall = (distance: number, [full, none]: number[]) => Math.max(0, Math.min(1, (none - distance) / (none - full)));

/** What a sound warns the listener of, and how strongly (0 to 1); undefined if of nothing. */
export function dangerOf(cue: SoundCue): { of: Warning; level: number } | undefined {
  const warn = (of: Warning, level: number) => (level > 0 ? { of, level } : undefined);
  if (cue.kind === "crack") return warn("crack", 1);
  if (cue.local) return undefined;
  if (cue.kind === "incoming") return warn("shell", fall(cue.distance, focusRules.shell));
  if (!cue.hostile) return undefined;
  if (shotKinds.has(cue.kind)) return warn("shot", cue.aimed ? 1 : fall(cue.distance, focusRules.shot));
  if (stepKinds.has(cue.kind)) return warn("steps", fall(cue.distance, focusRules.steps));
  return undefined;
}
/** How loud a sound is played for what it means, as a share of its own level. */
export function emphasis(cue: SoundCue) {
  const danger = dangerOf(cue);
  if (danger) return 1 + (focusRules.lift[danger.of] - 1) * danger.level;
  if (cue.local) return stepKinds.has(cue.kind) ? focusRules.ownSteps : 1;
  if (cue.hostile) return 1;
  return shotKinds.has(cue.kind) ? focusRules.friendShot : stepKinds.has(cue.kind) ? focusRules.friendSteps : 1;
}

export class SoundFocus {
  /** The way into the battle's mix, and into its echo, for what may be pushed back. */
  readonly rest: GainNode;
  readonly restEcho: GainNode;
  private low = 1;
  private until = 0;
  /** `ambience` is a stage of its own on the ambience's way out: it drops too. */
  constructor(
    private context: BaseAudioContext,
    battle: AudioNode,
    readonly ambience: GainNode,
  ) {
    this.rest = context.createGain();
    this.restEcho = context.createGain();
    this.rest.connect(battle);
  }
  /** Whether a sound belongs with the rest of the battle. The player's own sounds and near bursts never do. */
  back(cue: SoundCue) {
    return !cue.local && !dangerOf(cue) && !(burstKinds.has(cue.kind) && cue.distance < focusRules.burst);
  }
  /** Drop the rest back while a dangerous sound, reaching the ear at `at`, is heard. */
  hear(cue: SoundCue, at: number) {
    const danger = dangerOf(cue);
    if (!danger) return;
    const { drop, hold, attack, release } = focusRules;
    let from = at,
      to = at + hold[danger.of];
    if (cue.kind === "incoming") {
      // A shell comes through as it nears, over its last second.
      const lands = at + (cue.path?.at(-1)?.t ?? 1);
      from = Math.max(at, lands - 1);
      to = lands;
    }
    let low = 1 - (1 - drop[danger.of]) * danger.level;
    // Several at once: as low as the lowest asks, for as long as the last.
    if (from < this.until) {
      if (low >= this.low && to <= this.until) return;
      low = Math.min(low, this.low);
      to = Math.max(to, this.until);
    }
    this.low = low;
    this.until = to;
    for (const { gain } of [this.rest, this.restEcho, this.ambience]) {
      gain.cancelScheduledValues(from);
      gain.setTargetAtTime(low, from, attack);
      gain.setTargetAtTime(1, to, release);
    }
  }
  reset() {
    this.low = 1;
    this.until = 0;
    for (const { gain } of [this.rest, this.restEcho, this.ambience]) {
      gain.cancelScheduledValues(this.context.currentTime);
      gain.setValueAtTime(1, this.context.currentTime);
    }
  }
}
