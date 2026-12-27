// A hit of the player's own as one beat. The battle tells of a hit in several
// events (the round's impact, the damage, the man going down or dying), and a
// shotgun's in nine of them. This gathers what one frame brings into one beat,
// so the mark, its sound, the man's flinch and the pad's knock all start on
// the same picture (src/app/hit-feel.ts).
import type { Event } from "./sim-types";
import type { V3 } from "./engine/vec";
import type { HitZone } from "./weapon-stats";

/** What the hit did, lightest first. */
export const hitGrades = ["hit", "head", "down", "kill"] as const;
export type HitGrade = (typeof hitGrades)[number];

export interface StruckMan {
  id: number;
  grade: HitGrade;
  /** Health it took. */
  amount: number;
  zone: HitZone | "blast";
  by: Blow;
  /** Where the blow came from, where it struck, and where he stood when it did. */
  from?: V3;
  at?: V3;
  stood?: V3;
  /** The battle's tick of the blow. */
  tick: number;
}
export interface HitBeat {
  grade: HitGrade;
  /** 0.6 for a pistol's graze to 1.3 for the heaviest: how hard everything about it reads. */
  weight: number;
  men: StruckMan[];
}
export type Blow = "bullet" | "melee" | "grenade" | "artillery";

export const hitWeight = (amount: number) => Math.max(0.6, Math.min(1.3, 0.55 + amount / 100));

// Gas, fire and bleeding hurt bit by bit, long after the trigger: no beat.
const blows = new Set<string>(["bullet", "melee", "grenade", "artillery"] satisfies Blow[]);
type Side = { team: string };

/** A round of the player's in an enemy: its sound comes with the mark (src/hit-sound.ts), not from where it struck. */
export const ownHit = (e: Extract<Event, { type: "impact" }>, player: number, players: readonly (Side | undefined)[]) =>
  e.hit && e.actor === player && e.target !== null && players[e.target]?.team !== players[player]?.team;

export class HitBeats {
  private men = new Map<number, StruckMan>();
  // Events already felt as their snapshot arrived (co-op), a playout delay before the page shows them.
  private felt = new Set<number>();
  // Men of this side struck by a blow of the player's that is not over yet: a death or a fall belongs to it.
  private blow = new Map<number, number>();

  reset() {
    this.men.clear();
    this.felt.clear();
    this.blow.clear();
  }

  /**
   * One event of the battle. `early`: heard as it arrived from the room, before
   * the world on screen reaches it. Returns whether it was felt then already.
   */
  event(e: Event, player: number, players: readonly (Side | undefined)[], early = false): boolean {
    if (e.type !== "damage" && e.type !== "downed" && e.type !== "death" && e.type !== "impact") return false;
    if (!early && this.felt.delete(e.id)) return true;
    const own = this.own(e, player, players);
    if (own && early) this.felt.add(e.id);
    return false;
  }

  private own(e: Event, player: number, players: readonly (Side | undefined)[]) {
    if (e.type === "impact") {
      // The round's own mark on him: where it struck, for the side he turns from.
      if (!e.hit || e.actor !== player || e.target === null) return false;
      const man = this.men.get(e.target);
      if (man) man.at = e.at;
      return true;
    }
    if (e.type === "damage") {
      if (e.source !== player || e.actor === player || !blows.has(e.kind ?? "bullet") || players[e.actor]?.team === players[player]?.team)
        return false;
      const man = this.men.get(e.actor),
        by = (e.kind ?? "bullet") as Blow,
        zone = by === "grenade" || by === "artillery" ? "blast" : (e.zone ?? "chest"),
        grade: HitGrade = zone === "head" ? "head" : "hit";
      this.blow.set(e.actor, e.tick);
      if (man) {
        man.amount += e.amount ?? 0;
        man.tick = e.tick;
        if (grade === "head") this.raise(man, "head");
      } else
        this.men.set(e.actor, {
          id: e.actor,
          grade,
          amount: e.amount ?? 0,
          zone,
          by,
          tick: e.tick,
          ...(e.from ? { from: e.from } : {}),
          ...(e.at ? { stood: e.at } : {}),
        });
      return true;
    }
    if (e.type !== "downed" && e.type !== "death") return false;
    // Told in the same tick as the blow that did it.
    const mine = this.blow.get(e.actor) === e.tick,
      man = this.men.get(e.actor);
    if (mine && man) this.raise(man, e.type === "death" ? "kill" : "down");
    return mine;
  }

  private raise(man: StruckMan, grade: HitGrade) {
    if (hitGrades.indexOf(grade) > hitGrades.indexOf(man.grade)) man.grade = grade;
  }

  /** What has been struck since the last picture, once. */
  take(): HitBeat | undefined {
    if (!this.men.size) return undefined;
    const men = [...this.men.values()];
    this.men.clear();
    this.blow.clear();
    return {
      men,
      grade: men.reduce<HitGrade>((g, m) => (hitGrades.indexOf(m.grade) > hitGrades.indexOf(g) ? m.grade : g), "hit"),
      weight: Math.max(...men.map((m) => hitWeight(m.amount))),
    };
  }
}
