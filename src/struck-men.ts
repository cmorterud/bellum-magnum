// The men the player has just struck, as this page shows them. The battle's
// own record of a hit (Soldier.lastHit) starts a tick or two behind the mark
// at the crosshair, and online a whole playout delay behind it. A man struck
// by the player's own round flinches from the picture the mark appears on,
// harder for a heavier round, and jolts as he starts to fall.
//
// Presentation only: nothing here reaches the simulation.
import { flinchTicks, hitFlinch, hitStumble, type Flinch, type HitRecord } from "./hit-reaction";

export const struckRules = {
  // Ticks already gone by on the first picture, so it shows him moving.
  head: 1,
  // A falling man's jolt is over by now, before his body goes loose.
  fall: 8,
  // How long the battle's own record of the same blow is kept out: online it comes this late.
  covered: 60,
  // Harder than the battle's own flinch: this one answers the player's trigger.
  force: 1.8,
  // A stumble is large already, and any larger he would be on the ground.
  trip: 1.2,
  // Small in the sights, he moves more to be seen to move: a third again at 60 m.
  far: 180,
  most: 1.33,
};
interface Struck {
  hit: HitRecord;
  /** How much larger he moves than the battle has it. */
  size: number;
  /** The battle's tick of the blow: its own record of it, or an older one, adds nothing. */
  covers: number;
  /** The screen's tick on the first picture; undefined until one is drawn. */
  since?: number;
  /** He has done flinching. */
  over?: boolean;
}

export class StruckMen {
  private men = new Map<number, Struck>();
  /** `distance`: metres to him as the sights show him, nearer through a scope. */
  strike(id: number, hit: Omit<HitRecord, "tick">, covers: number, distance = 0) {
    this.men.set(id, {
      hit: { ...hit, tick: 0 },
      covers,
      size: struckRules.force * Math.min(struckRules.most, 1 + distance / struckRules.far),
    });
  }
  clear() {
    this.men.clear();
  }
  /** Whether he must be drawn in full, every picture, however far off. */
  has(id: number) {
    const man = this.men.size ? this.men.get(id) : undefined;
    return !!man && !man.over;
  }
  /** Before a picture: starts the new ones' clocks and lets the finished ones go. */
  begin(tick: number) {
    for (const [id, man] of this.men) {
      man.since ??= tick - struckRules.head;
      man.hit.tick = man.since;
      const age = tick - man.since;
      man.over = age >= flinchTicks[man.hit.zone];
      if (age < 0 || age > struckRules.covered) this.men.delete(id);
    }
  }
  /** How he flinches now, or stumbles where he runs (`run` 0..1): from the player's own hit, or the battle's record of a later one. */
  flinch(id: number, last: HitRecord | null | undefined, tick: number, run = 0): Flinch {
    const man = this.men.get(id),
      own = man && !(last && last.tick > man.covers) ? man : undefined,
      hit = own ? own.hit : last,
      flinch = own ? scaled(hitFlinch(own.hit, tick), own.size) : hitFlinch(last, tick);
    if (!hit || run <= 0) return flinch;
    const trip = scaled(hitStumble(hit, tick), own ? Math.min(own.size, struckRules.trip) : 1);
    return blended(flinch, trip, Math.min(1, run));
  }
  /** The jolt laid over a man's fall, dead or wounded; undefined when it is over. */
  jolt(id: number, tick: number): Flinch | undefined {
    const man = this.men.get(id);
    if (!man || man.since === undefined || man.hit.zone === "blast") return undefined;
    const left = 1 - (tick - man.since) / struckRules.fall;
    if (left <= 0) return undefined;
    return scaled(hitFlinch(man.hit, tick), left * man.size);
  }
}
const scaled = (f: Flinch, k: number): Flinch => ({
  twist: f.twist * k,
  pitch: f.pitch * k,
  roll: f.roll * k,
  drop: f.drop * k,
  upper: f.upper * k,
});
const blended = (a: Flinch, b: Flinch, u: number): Flinch => ({
  twist: a.twist + (b.twist - a.twist) * u,
  pitch: a.pitch + (b.pitch - a.pitch) * u,
  roll: a.roll + (b.roll - a.roll) * u,
  drop: a.drop + (b.drop - a.drop) * u,
  upper: a.upper + (b.upper - a.upper) * u,
});
/** One page, one battle on it. */
export const struckMen = new StruckMen();
