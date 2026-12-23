// Attack and defend on the HUD and in the briefing: the phase strip under the
// score, flag labels, the clock, announcer banners and the end of match line.
// Strings only, so it reads game state without touching the DOM.
import { factionFor, factions } from "./loadouts";
import { holdClock, holdCountdown, holdNotice, holdStrip, holdSummary } from "./hold-hud";
import { flagStatus, flagsTaken, laneBonus } from "./offensive";
import { laneRules } from "./offensive-lanes";
import { objectiveOrder } from "./objective-markers";
import { activeBarrage, attackSign, zeroHourRules } from "./zero-hour";
import type { MapDefinition } from "./map";
import type { Game } from "./simulation";
import type { Event, Sector, Team } from "./sim-types";
import { enemyAhead, hue, hueState, viewerOf } from "./team-colors";

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const name = (map: Pick<MapDefinition, "id">, team: Team) => factions[factionFor(map, team)].name;
const clock = (ticks: number) => {
  const s = Math.max(0, Math.ceil(ticks / 30));
  return `${Math.floor(s / 60)
    .toString()
    .padStart(2, "0")}:${(s % 60).toString().padStart(2, "0")}`;
};
const flagNames = (map: Pick<MapDefinition, "sectors">, ids: string[]) => {
  const names = ids.map((id) => map.sectors.find((s) => s.id === id)?.name ?? id);
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : (names[0] ?? "");
};
const ids = (list: string[]) => (list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list.at(-1)}` : (list[0] ?? ""));
const minutes = (seconds: number) =>
  seconds % 60 ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}` : `${seconds / 60}`;

// A small padlock for locked flags, drawn in the text colour.
export const padlock = `<svg class="padlock" viewBox="0 0 10 12" aria-hidden="true"><path d="M2.5 5V3.5a2.5 2.5 0 0 1 5 0V5" fill="none" stroke="currentColor" stroke-width="1.4"/><rect x="1" y="5" width="8" height="6.5" rx="1" fill="currentColor"/></svg>`;

// The time the attack has left.
export const offensiveClock = (g: Game) => (g.hold ? holdClock(g) : clock(g.offensive!.deadline - g.tick));

// Briefing paragraph for a map that plays attack and defend.
export function offensiveBrief(map: MapDefinition) {
  const plan = map.offensive!;
  const attacker = escape(name(map, plan.attacker)),
    defender = escape(name(map, plan.attacker === "blue" ? "red" : "blue"));
  const phases = plan.phases.map((p, i) => `${i + 1}: ${escape(flagNames(map, p.flags))} (${ids(p.flags)})`).join("; ");
  const held = plan.held?.length
    ? ` but ${attacker}'s own ${escape(flagNames(map, plan.held))} (${ids(plan.held)}), which stay locked in ${attacker}'s hands`
    : "";
  const zero = plan.zeroHour;
  const opening = !zero
    ? ""
    : ` Zero hour: the battle opens with ${zero.bombardSeconds} seconds of ${attacker}'s guns on ${defender}'s first line. ${attacker} waits in the jump-off trench for the whistles and ${defender} goes to ground; when the guns lift, ${attacker} goes over the top and ${defender} races back to the parapet.${zero.creep ? ` Then the guns walk a creeping barrage ahead of the attack, lifting ${zero.creep.liftMetres} m every ${zero.creep.liftSeconds} seconds, and again onto each later line. Keep about ${zeroHourRules.followGap} m behind it: a barrage kills whoever is under it, its own side included.` : " There is no creeping barrage in 1915: whoever crosses does it in the open."} The clock starts at the whistle.`;
  if (plan.lanes) {
    const bonus = laneBonus(plan, map.sectors.length);
    const lanes = plan.lanes
      .map((l) => `${escape(l.name)}: ${escape(l.flags.map((id) => flagNames(map, [id])).join(", then "))} (${l.flags.join(", ")})`)
      .join("; ");
    return `${attacker} attacks and ${defender} defends.${opening.replace(", and again onto each later line", "")} ${defender} starts holding every flag${held}. The attack runs in ${plan.lanes.length} lanes, each on its own: ${lanes}. When a flag falls, the next one in its lane opens straight away, so a breakthrough can press on or turn on the lane beside it. ${defender} has ${laneRules.counterattackTicks / 30} seconds to win a fallen flag back before it locks. The attack starts with ${minutes(plan.clock.start)} minutes and ${plan.pool.perSoldier} reinforcements per soldier; each flag taken adds ${minutes(bonus.seconds)} minutes and ${bonus.perSoldier} more per soldier. Soldiers come back behind their own lane's front, and a fallen player can pick the lane. Capture works as in domination: neutralize, then hold the ring for 15 seconds. ${defender} redeploys without limit, ${plan.defenderRespawn ?? 5} seconds after falling. ${attacker} wins by taking every flag; ${defender} wins if the clock runs out, or if ${attacker} runs out of reinforcements with nobody left standing.`;
  }
  return `${attacker} attacks and ${defender} defends.${opening} ${defender} starts holding every flag${held}. Take them phase by phase: ${phases}. Only the open phase's flags can be captured; later flags are locked. Once every flag of a phase is yours (or as many as it asks for) it locks in your hands and the next opens. The attack starts with ${minutes(plan.clock.start)} minutes and ${plan.pool.perSoldier} reinforcements per soldier; each phase taken adds ${minutes(plan.clock.perPhase)} minutes and ${plan.pool.perPhase} more per soldier, ${attacker} deploys closer behind the line it took, and ${defender} falls back to the next. Capture works as in domination: neutralize, then hold the ring for 15 seconds. ${defender} redeploys without limit, ${plan.defenderRespawn ?? 5} seconds after falling. ${attacker} wins by taking the last phase; ${defender} wins if the clock runs out, or if ${attacker} runs out of reinforcements with nobody left standing.`;
}

// The strip under the score: the phase, the attacker's pool and each flag.
export function offensiveStrip(g: Game) {
  if (g.hold) return holdStrip(g);
  const o = g.offensive!,
    r = g.reinforcements;
  const attacker = name(g.map, o.attacker).toUpperCase();
  const phase = Math.min(o.phase + 1, o.phases.length);
  const left = r.remaining[o.attacker];
  const low = left <= Math.max(3, Math.ceil(r.pool[o.attacker] * 0.25));
  const order = objectiveOrder(g);
  const tag = `<span class="mode-tag offensive-tag">${o.lanes ? `${flagsTaken(o)} / ${g.sectors.length} FLAGS TAKEN` : `PHASE ${phase} / ${o.phases.length}`}${order ? `<b class="objective-order ${viewerOf(g) === o.attacker ? "attack" : "defend"}">${order}</b>` : ""}<small class="${hue(g, o.attacker)}${low ? " low" : ""}">${escape(attacker)} · ${left} ${left === 1 ? "REINFORCEMENT" : "REINFORCEMENTS"}</small></span>`;
  const chip = (s: Sector, i: number, first = false) => {
    const status = flagStatus(g, i);
    const state = hueState(g, status === "open" ? (s.contested ? "contested" : (s.owner ?? "")) : (s.owner ?? ""));
    const title = `${s.id}${s.name ? " · " + s.name : ""} · ${status === "locked" ? (o.lanes ? "Locked until the flag before it falls" : "Locked until an earlier phase falls") : status === "taken" ? "Taken and locked" : s.contested ? "Contested" : s.owner ? `Held by ${name(g.map, s.owner)}` : "Neutral"}`;
    return `<span class="sector flag-sector ${state} ${status}${status === "open" ? " active" : ""}${first ? " lane-start" : ""}" title="${escape(title)}">${s.id}${status === "open" ? "" : padlock}<div class="bar"><i class="${enemyAhead(s.control, viewerOf(g)) ? "redbar" : ""}" style="width:${Math.abs(s.control) * 100}%"></i></div></span>`;
  };
  // Lanes read as files of flags, the attacker's end first.
  if (o.lanes) return tag + o.lanes.map((l, k) => l.flags.map((i, n) => chip(g.sectors[i], i, k > 0 && n === 0)).join("")).join("");
  return tag + g.sectors.map((s, i) => chip(s, i)).join("");
}

// The flag the player stands on, for the capture prompt.
export function offensiveFlagNote(g: Game, s: Sector) {
  const status = flagStatus(g, s);
  return status === "locked"
    ? g.offensive?.lanes
      ? "LOCKED · TAKE THE FLAG BEFORE IT FIRST"
      : "LOCKED · TAKE THE EARLIER PHASE FIRST"
    : status === "taken"
      ? "TAKEN · LOCKED"
      : undefined;
}

export function offensiveEndReason(g: Game) {
  const o = g.offensive;
  if (!o || g.hold) return "";
  const attacker = name(g.map, o.attacker);
  if (o.result === "taken") return `${attacker} took every ${o.lanes ? "flag" : "phase"}`;
  if (o.result === "time" && o.lanes) return `${attacker} ran out of time with ${flagsTaken(o)} of ${g.sectors.length} flags taken`;
  if (o.result === "time") return `${attacker} ran out of time in phase ${o.phase + 1}`;
  return "";
}

// The end of match line's mode and score: phases taken, not points.
export const offensiveSummary = (g: Game) => {
  const o = g.offensive!;
  if (o.lanes) return `Attack and defend · ${flagsTaken(o)} of ${g.sectors.length} flags taken`;
  return g.hold ? holdSummary(g) : `Attack and defend · ${Math.min(o.phase, o.phases.length)} of ${o.phases.length} phases taken`;
};

// Banners for a phase falling and for the clock, worded from the player's side.
export class OffensiveNotices {
  private notice = { text: "", until: 0, urgent: false };
  private warned = new Set<string>();
  reset() {
    this.notice = { text: "", until: 0, urgent: false };
    this.warned.clear();
  }
  event(g: Game, e: Event, now: number) {
    const o = g.offensive;
    if (g.hold) {
      const told = holdNotice(g, e);
      if (told) this.notice = { text: told.text, until: now + told.ms, urgent: told.urgent };
      return;
    }
    if (e.type === "zeroHour" && e.phase === "whistle" && o) {
      const attacking = g.players[0].team === o.attacker;
      this.notice = {
        text: attacking ? "ZERO HOUR · OVER THE TOP" : "THE GUNS HAVE LIFTED · MAN THE PARAPET",
        until: now + 3500,
        urgent: !attacking,
      };
      return;
    }
    if (e.type !== "offensive" || !o) return;
    const attacking = g.players[0].team === o.attacker;
    if (e.phase === "retaken") {
      this.notice = {
        text: `${flagNames(g.map, [e.flag]).toUpperCase()} ${attacking ? "LOST AGAIN" : "WON BACK"} · ${e.lane.toUpperCase()} LANE`,
        until: now + 5000,
        urgent: attacking,
      };
      return;
    }
    if (e.phase === "taken" && e.lane) {
      const place = flagNames(g.map, e.flags).toUpperCase(),
        next = e.lane.opens && flagNames(g.map, [e.lane.opens]).toUpperCase();
      this.notice = {
        text: !next
          ? `${place} TAKEN · ${e.lane.name.toUpperCase()} LANE THROUGH`
          : attacking
            ? `${place} TAKEN · ON TO ${next}${e.added.seconds ? ` · +${clock(e.added.seconds * 30)}` : ""}`
            : `${place} LOST · WIN IT BACK OR HOLD ${next}`,
        until: now + 6000,
        urgent: !attacking,
      };
      return;
    }
    if (e.phase === "taken") {
      const places = flagNames(g.map, e.flags).toUpperCase();
      this.notice = {
        text:
          e.next === null
            ? `${places} TAKEN`
            : `${places} TAKEN · PHASE ${e.next + 1} OPEN · +${clock(e.added.seconds * 30)} · ${attacking ? `+${e.added.reinforcements} REINFORCEMENTS` : "FALL BACK TO THE NEXT LINE"}`,
        until: now + 6000,
        urgent: !attacking,
      };
    }
  }
  // Zero hour: the countdown to the whistle, then the barrage to follow.
  private zeroHour(g: Game, now: number) {
    const o = g.offensive,
      z = o?.zeroHour;
    if (!o || !z) return false;
    const attacking = g.players[0].team === o.attacker;
    if (g.tick < z.at) {
      const left = clock(z.at - g.tick).replace(/^00:/, "0:");
      this.notice = attacking
        ? { text: `ZERO HOUR IN ${left} · WAIT FOR THE WHISTLE`, until: now + 200, urgent: false }
        : { text: `BOMBARDMENT · TAKE COVER · THE GUNS LIFT IN ${left}`, until: now + 200, urgent: true };
      return true;
    }
    const b = activeBarrage(g);
    if (b?.barrage.kind === "bombard" && b.barrage.phase > 0) {
      const left = clock(Math.max(0, b.barrage.end - g.tick)).replace(/^00:/, "0:");
      this.notice = attacking
        ? {
            text: b.firing
              ? `THE GUNS ARE ON THE NEXT LINE · FORM UP · GO AT THE WHISTLE IN ${left}`
              : "THE GUNS ARE LIFTING ONTO THE NEXT LINE · FORM UP",
            until: now + 200,
            urgent: false,
          }
        : { text: `BOMBARDMENT · TAKE COVER · THE GUNS LIFT IN ${left}`, until: now + 200, urgent: true };
      return true;
    }
    if (b?.barrage.kind === "creep" && g.tick >= z.at + 90) {
      const me = g.players[0],
        ahead = me.hp > 0 && me.x * attackSign(o.attacker) > b.near - zeroHourRules.followGap * 0.5;
      this.notice = attacking
        ? {
            text: !b.firing
              ? "THE GUNS ARE LIFTING ONTO THE NEXT LINE · FORM UP"
              : ahead
                ? "TOO CLOSE · DROP BACK BEHIND THE BARRAGE"
                : "FOLLOW THE BARRAGE IN",
            until: now + 200,
            urgent: ahead,
          }
        : { text: "CREEPING BARRAGE · KEEP DOWN · THEY ARE COMING BEHIND IT", until: now + 200, urgent: true };
      return true;
    }
    return false;
  }
  // A minute and then ten seconds before the clock runs out.
  tick(g: Game, now: number) {
    const o = g.offensive;
    if (!o || g.phase !== "playing") return;
    if (g.hold) {
      const text = holdCountdown(g);
      if (text) this.notice = { text, until: now + 200, urgent: true };
      return;
    }
    // A phase falling or the whistle keeps its banner up for its time.
    if (now >= this.notice.until && this.zeroHour(g, now)) return;
    const left = Math.ceil((o.deadline - g.tick) / 30);
    for (const mark of [60, 10]) {
      const key = `${o.deadline}:${mark}`;
      if (left > mark || left <= mark - 3 || this.warned.has(key)) continue;
      this.warned.add(key);
      {
        const attacking = g.players[0].team === o.attacker;
        this.notice = {
          text: `${mark === 60 ? "ONE MINUTE" : "TEN SECONDS"} LEFT · ${attacking ? "TAKE THE OPEN FLAGS" : "HOLD ON"}`,
          until: now + 4000,
          urgent: attacking,
        };
      }
    }
  }
  text(now: number) {
    return now < this.notice.until ? this.notice.text : "";
  }
  urgent(now: number) {
    return now < this.notice.until && this.notice.urgent;
  }
}
