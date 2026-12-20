import { angleDelta } from "./awareness";

// On-screen sound cues (Controls: "Show sounds on screen"), for players who
// can't hear the battle: a shell coming in near you, enemy fire close by and
// rounds cracking past, each shown as a labelled marker on a ring around the
// crosshair, turned the way the sound came from. Purely a view: it reads
// events and audio cues and never touches the simulation.

export type CueKind = "shell" | "gunfire" | "nearMiss";
type Cue = { kind: CueKind; x: number; z: number; until: number; shown: number };

export const soundCueRules = {
  // A shell is flagged when it will land this close (m).
  shellRange: 50,
  // Enemy fire this close (m) is flagged.
  gunfireRange: 35,
  // How long a marker stays (ms), fading over its last third.
  shellMs: 2200,
  gunfireMs: 1400,
  nearMissMs: 1600,
  // Markers of one kind closer than this (radians) merge.
  merge: 0.4,
  max: 6,
};
export const cueLabels: Record<CueKind, string> = { shell: "SHELL", gunfire: "GUNFIRE", nearMiss: "NEAR MISS" };

export class SoundCues {
  private cues: Cue[] = [];
  enabled = false;

  reset() {
    this.cues = [];
  }

  /** A sound from (x, z) heard by a listener at `ear`, `now` in ms. */
  hear(kind: CueKind, from: { x: number; z: number }, ear: { x: number; z: number }, now: number) {
    if (!this.enabled) return;
    const range = kind === "shell" ? soundCueRules.shellRange : kind === "gunfire" ? soundCueRules.gunfireRange : Infinity;
    const d = Math.hypot(from.x - ear.x, from.z - ear.z);
    if (d > range || !Number.isFinite(d)) return;
    const ms = kind === "shell" ? soundCueRules.shellMs : kind === "gunfire" ? soundCueRules.gunfireMs : soundCueRules.nearMissMs;
    const bearing = bearingTo(ear, from);
    const same = this.cues.find(
      (c) => c.kind === kind && c.until > now && Math.abs(angleDelta(bearingTo(ear, c), bearing)) < soundCueRules.merge,
    );
    if (same) Object.assign(same, { x: from.x, z: from.z, until: now + ms });
    else this.cues.push({ kind, x: from.x, z: from.z, until: now + ms, shown: ms });
    this.cues = this.cues.filter((c) => c.until > now).slice(-soundCueRules.max);
  }

  /** The markers for a listener at `ear` looking along `yaw`. */
  html(ear: { x: number; z: number }, yaw: number, now: number) {
    this.cues = this.cues.filter((c) => c.until > now);
    return this.cues
      .map((c) => {
        const turn = angleDelta(yaw, bearingTo(ear, c)),
          left = c.until - now,
          fade = Math.min(1, left / (c.shown / 3));
        return `<div class="sound-cue ${c.kind}" style="--turn:${turn.toFixed(3)}rad;opacity:${fade.toFixed(2)}"><span>${cueLabels[c.kind]}</span></div>`;
      })
      .join("");
  }
}

// The same bearing convention as the damage arcs (src/combat-feedback.ts).
export const bearingTo = (from: { x: number; z: number }, to: { x: number; z: number }) => Math.atan2(to.x - from.x, -(to.z - from.z));
