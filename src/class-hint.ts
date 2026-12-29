// The class that answers what just killed him: on the death card, one line and
// one key to come back as it (src/app/hud.ts). It goes by how he died and only
// names a kit his side has here, and each kit only a couple of times a battle.
import type { DeathReport } from "./combat-history";
import { kitIssued } from "./issued-kits";
import { factionFor, type Loadout } from "./loadouts";
import { mortarRules } from "./mortar-stats";
import type { Soldier } from "./sim-types";
import type { Game } from "./simulation";
import { classOfLoadout } from "./soldier-classes";
import { weaponStats } from "./weapon-stats";

export const classHintRules = {
  /** Shot from farther off than this, he wants a telescope (metres). */
  far: 70,
  /** Shot from nearer than this, he wants a quicker rifle. */
  near: 15,
  /** So many of his side lying wounded this near want a medic. */
  wounded: 3,
  woundedReach: 30,
  /** How often one battle may suggest the same kit. */
  perKit: 2,
};

export interface ClassHint {
  kit: Loadout;
  why: string;
}
export interface DeathScene {
  report: Pick<DeathReport, "kind" | "weapon" | "distance">;
  /** Killed by the crew of a tank, whatever they fired. */
  byTank: boolean;
  /** How many of his side lay wounded near him. */
  wounded: number;
}

/** What would have helped, best first; the caller drops what his side has not got. */
export function answersTo({ report, byTank, wounded }: DeathScene): ClassHint[] {
  const hints: ClassHint[] = [];
  if (report.kind === "redeploy") return hints;
  if (byTank || report.weapon === "Tank gun")
    hints.push({ kit: "antiTank", why: "Your bullets go through tanks." }, { kit: "sapper", why: "Your big charges hurt tanks." });
  const role = weaponStats.find((w) => w.name === report.weapon)?.role,
    metres = report.distance ?? 0;
  if (
    report.kind === "bullet" &&
    (role === "machineGun" || role === "emplaced") &&
    metres >= mortarRules.minRange &&
    metres <= mortarRules.maxRange
  )
    hints.push({ kit: "mortar", why: "Drop bombs on that machine gun." });
  if (wounded >= classHintRules.wounded) hints.push({ kit: "medic", why: "Friends near you need help." });
  if (report.kind === "bullet" && metres > classHintRules.far) hints.push({ kit: "marksman", why: "Shoot back from far away." });
  if (report.kind === "bullet" && metres > 0 && metres < classHintRules.near) hints.push({ kit: "assault", why: "Shoot faster up close." });
  return hints;
}

/** One battle's suggestions: worked out once as he falls, so the line holds still while he reads it. */
export class ClassHints {
  private game?: Game;
  private life = -1;
  private now?: ClassHint;
  private given = new Map<Loadout, number>();

  /** The suggestion for this death, until he has taken it. `learning`: his first battles, where only a tank is worth a new class. */
  of(g: Game, p: Soldier, next: Loadout, learning: boolean): ClassHint | undefined {
    if (g !== this.game) {
      this.game = g;
      this.life = -1;
      this.given.clear();
    }
    if (!p.lastDeath) return undefined;
    if (p.deaths !== this.life) {
      this.life = p.deaths;
      this.now = this.pick(g, p, next, learning);
      if (this.now) this.given.set(this.now.kit, (this.given.get(this.now.kit) ?? 0) + 1);
    }
    return this.now?.kit === next ? undefined : this.now;
  }

  private pick(g: Game, p: Soldier, next: Loadout, learning: boolean) {
    const report = p.lastDeath!,
      killer = g.players.find((q) => q.id === report.source);
    const byTank = killer?.team !== p.team && killer?.tank !== undefined;
    const wounded = g.players.filter(
      (q) => q.team === p.team && q.id !== p.id && !!q.downed && Math.hypot(q.x - p.x, q.z - p.z) < classHintRules.woundedReach,
    ).length;
    const faction = p.faction ?? factionFor(g.map, p.team);
    // Never what he already is: an engineer hears of the anti-tank rifle, a sniper not of the other sniper's.
    return answersTo({ report, byTank, wounded }).find(
      (h) =>
        kitIssued(g.map, faction, h.kit, g.tanks.enabled) &&
        h.kit !== next &&
        (h.kit === "antiTank" || h.kit === "mortar" || classOfLoadout[h.kit] !== classOfLoadout[next]) &&
        (!learning || h.kit === "antiTank" || h.kit === "sapper") &&
        (this.given.get(h.kit) ?? 0) < classHintRules.perKit,
    );
  }
}
