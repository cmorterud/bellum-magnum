// The player's own hits on this page: the mark at the crosshair, its sound,
// the struck man's flinch and the pad's knock, all begun by the same picture.
import { dist } from "../map";
import { HitBeats, hitWeight } from "../hit-beat";
import { struckSide } from "../hit-reaction";
import { playHit } from "../hit-sound";
import type { Event } from "../sim-types";
import { struckMen } from "../struck-men";
import { audio, game, renderer } from "./battle-state";
import { padPlay } from "./controls";
import { hitMark } from "./page-shell";

export class HitFeel {
  private beats = new HitBeats();

  reset() {
    this.beats.reset();
    struckMen.clear();
    hitMark.clear();
  }
  /** One event as the page shows it; true when it was felt as it arrived. */
  event(e: Event) {
    return this.beats.event(e, game.localPlayerId, game.players);
  }
  /** Online: a snapshot's events as they arrive, a playout delay before the page shows them. */
  arrived(events: readonly Event[], seat: number | null | undefined) {
    if (seat === null || seat === undefined || !game) return;
    for (const e of events) {
      this.beats.event(e, seat, game.players, true);
      if (e.type !== "impact" || !e.hit || e.actor !== seat || e.target === null) continue;
      // The puff goes where he is on screen, which is where he was.
      const man = game.players[e.target],
        hurt = events.find((q) => q.type === "damage" && q.actor === e.target && q.tick === e.tick),
        stood = hurt?.type === "damage" ? hurt.at : undefined;
      if (!man) continue;
      const at = stood ? { x: e.at.x + man.x - stood.x, y: e.at.y + man.y - stood.y, z: e.at.z + man.z - stood.z } : e.at;
      renderer?.impactEffect({ ...e, at });
    }
  }
  /** A round through an enemy tank's plate: the mark stands with the words under it. */
  pierced() {
    hitMark.show("armour");
  }
  /** Before a picture is drawn: whatever has been struck since the last one. */
  beat() {
    const beat = this.beats.take();
    if (!beat) return;
    const own = game.localPlayer,
      zoom = Math.tan(((renderer.camera.camera?.fov ?? 70) * Math.PI) / 360) / Math.tan((50 * Math.PI) / 360);
    for (const man of beat.men) {
      const q = game.players[man.id];
      // A blade's blow has its own (src/melee-pose.ts).
      if (!q || man.by === "melee") continue;
      const from = man.from ?? own;
      struckMen.strike(
        man.id,
        // Where it struck counts from where he stood then, not from where he is drawn.
        {
          zone: man.zone,
          strength: hitWeight(man.amount),
          ...struckSide({ ...q, ...man.stood, yaw: q.yaw }, man.zone, from, man.at ?? from),
        },
        man.tick,
        dist(q, own) * Math.min(1, zoom),
      );
    }
    hitMark.show(beat.grade, beat.weight);
    padPlay?.struck(beat.weight, beat.grade === "down" || beat.grade === "kill");
    // A shell's hits come under its burst, and a blade has its own sound.
    if (audio && beat.men.some((m) => m.by === "bullet" || m.by === "grenade")) playHit(audio, beat.grade, beat.weight);
  }
}
export const hitFeel = new HitFeel();
