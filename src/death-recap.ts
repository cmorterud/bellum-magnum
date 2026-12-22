// The rest of the death card (src/combat-feedback.ts): how the fight that
// killed you stood. What the killer had left and what you had done to them,
// who else hit you this life, and how the two of you stand over the battle.
//
// Kept on the page from the events every screen already gets, solo or online,
// so nothing extra is sent and no other soldier's state is read later than
// the moment of death.
import type { DeathReport } from "./combat-history";
import type { Game } from "./simulation";
import type { Event } from "./sim-types";
import { shownName } from "./soldier-names";

export type Recap = {
  /** Which death this is (Soldier.deaths). */
  life: number;
  /** The enemy who killed you, if one did. */
  killer?: {
    id: number;
    /** Health they had left; 0 when they fell too. */
    health: number;
    /** What you had done to them since they last came up. */
    dealt: number;
    /** Over the battle, this death included. */
    killedYou: number;
    youKilled: number;
  };
  /** The other enemies who hurt you this life, worst first. */
  others: { id: number; damage: number }[];
};

export const recapRules = {
  // Others named on the card.
  others: 2,
  // A scratch isn't worth a name.
  leastDamage: 5,
};

const add = (m: Map<number, number>, id: number, n: number) => m.set(id, (m.get(id) ?? 0) + n);

export class DeathRecap {
  private readonly taken = new Map<number, number>();
  private readonly dealt = new Map<number, number>();
  private readonly killedBy = new Map<number, number>();
  private readonly killed = new Map<number, number>();
  /** The last death's, until the next battle. */
  last?: Recap;

  reset() {
    for (const m of [this.taken, this.dealt, this.killedBy, this.killed]) m.clear();
    this.last = undefined;
  }

  event(g: Game, e: Event) {
    const me = g.localPlayerId;
    if (e.type === "damage" && (e.amount ?? 0) > 0) {
      if (e.actor === me) add(this.taken, e.source, e.amount!);
      else if (e.source === me) add(this.dealt, e.actor, e.amount!);
    } else if (e.type === "respawn") {
      if (e.actor === me) this.taken.clear();
      else this.dealt.delete(e.actor);
    } else if (e.type === "death" && e.killer === me && e.actor !== me) add(this.killed, e.actor, 1);
    else if (e.type === "death" && e.actor === me) this.last = this.recap(g, e.killer, e.report);
  }

  private recap(g: Game, killerId: number | undefined, report: DeathReport | undefined): Recap {
    const me = g.localPlayer,
      killer = killerId === undefined || killerId === me.id ? undefined : g.players[killerId];
    if (killer) add(this.killedBy, killer.id, 1);
    const others = [...this.taken]
      .filter(
        ([id, damage]) =>
          id !== killer?.id && damage >= recapRules.leastDamage && g.players[id] !== undefined && g.players[id].team !== me.team,
      )
      .map(([id, damage]) => ({ id, damage }))
      .sort((a, b) => b.damage - a.damage || a.id - b.id)
      .slice(0, recapRules.others);
    return {
      life: report?.life ?? me.deaths,
      others,
      ...(killer
        ? {
            killer: {
              id: killer.id,
              health: Math.max(0, killer.hp),
              dealt: this.dealt.get(killer.id) ?? 0,
              killedYou: this.killedBy.get(killer.id) ?? 1,
              youKilled: this.killed.get(killer.id) ?? 0,
            },
          }
        : {}),
    };
  }

  /** The card's extra lines for the death reported, or none. */
  html(g: Game, report: DeathReport) {
    const r = this.last;
    if (!r || r.life !== report.life || report.kind === "redeploy") return "";
    const lines = recapLines(g, r);
    return lines.length ? `<ul class="death-recap">${lines.map((l) => `<li>${l}</li>`).join("")}</ul>` : "";
  }
}

const times = (n: number) => (n === 1 ? "once" : n === 2 ? "twice" : `${n} times`);

/** Plain text lines: names here are the game's own, never typed by a player. */
export function recapLines(g: Pick<Game, "map" | "localPlayerId" | "humanPlayerIds" | "players">, r: Recap): string[] {
  const lines: string[] = [],
    k = r.killer;
  if (k) {
    const hurt = k.dealt >= 1 ? `you had hit them for ${Math.round(k.dealt)}` : "you never touched them";
    lines.push(k.health > 0 ? `They had <b>${Math.max(1, Math.round(k.health))} health</b> left · ${hurt}` : "They fell too");
  }
  if (r.others.length)
    lines.push(`Also hit you: ${r.others.map((o) => `${shownName(g, g.players[o.id])} <b>${Math.round(o.damage)}</b>`).join(", ")}`);
  if (k && (k.killedYou > 1 || k.youKilled > 0))
    lines.push(`This battle: killed you ${times(k.killedYou)}${k.youKilled ? ` · you killed them ${times(k.youKilled)}` : ""}`);
  return lines;
}
