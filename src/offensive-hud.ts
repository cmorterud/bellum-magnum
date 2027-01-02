// Attack and defend on the HUD and in the briefing: the phase strip under the
// score, flag labels, the clock, announcer banners and the end of match line.
// Strings only, so it reads game state without touching the DOM.
import { factionFor, factions } from "./loadouts";
import { hordeNotice, hordeStrip } from "./horde/hud";
import { holdClock, holdCountdown, holdNotice, holdStrip, holdSummary } from "./hold-hud";
import { ordersClock, ordersCountdown, ordersNotice, ordersStrip } from "./orders-hud";
import { flagJobNews, flagJobNext } from "./flag-jobs-view";
import { flagStatus, flagsTaken } from "./offensive";
import { prizeNote } from "./job-view";
import { lullLeft } from "./lull";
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
export const flagNames = (map: Pick<MapDefinition, "sectors">, ids: string[]) => {
  const names = ids.map((id) => map.sectors.find((s) => s.id === id)?.name ?? id);
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : (names[0] ?? "");
};
/** Flags as a player looks for them: by letter. "FLAGS A AND B". */
const flagCalls = (letters: string[]) => `${letters.length > 1 ? "FLAGS" : "FLAG"} ${ids(letters).toUpperCase()}`;
const ids = (list: string[]) => (list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list.at(-1)}` : (list[0] ?? ""));

// A small padlock for locked flags, drawn in the text colour.
export const padlock = `<svg class="padlock" viewBox="0 0 10 12" aria-hidden="true"><path d="M2.5 5V3.5a2.5 2.5 0 0 1 5 0V5" fill="none" stroke="currentColor" stroke-width="1.4"/><rect x="1" y="5" width="8" height="6.5" rx="1" fill="currentColor"/></svg>`;

// The time the attack has left.
export const offensiveClock = (g: Game) => (g.hold ? holdClock(g) : g.orders ? ordersClock(g) : clock(g.offensive!.deadline - g.tick));

// The orders for a map that plays attack and defend: how to win, what to do first, how you lose.
export function offensiveBrief(map: MapDefinition): string[] {
  const plan = map.offensive!;
  const attacker = escape(name(map, plan.attacker)),
    defender = escape(name(map, plan.attacker === "blue" ? "red" : "blue"));
  const lines = plan.phases.length;
  const split = plan.lanes ? `, in ${plan.lanes.length} lanes` : lines > 1 ? `, in ${lines} parts` : "";
  // Every lane starts at its own first flag.
  const first = plan.lanes ? plan.lanes.map((l) => l.flags[0]) : plan.phases[0].flags;
  const next = plan.lanes ? " Each flag you take opens the next one in its lane." : "";
  return [
    `<b>Win</b> ${attacker} attacks and must take every flag${split}. ${defender} must stop them.`,
    `<b>First</b> Go to the glowing flags: ${escape(ids(first))}.${next}${plan.zeroHour ? " Stay in the trench until the shelling stops." : ""}`,
    `<b>Lose</b> ${attacker} loses if time or lives run out. ${defender} loses if every flag falls.`,
  ];
}

// The strip under the score: the phase, the attacker's pool and each flag.
export function offensiveStrip(g: Game) {
  if (g.hold) return holdStrip(g);
  if (g.horde) return hordeStrip(g);
  if (g.orders) return ordersStrip(g);
  const o = g.offensive!,
    r = g.reinforcements;
  const attacking = viewerOf(g) === o.attacker;
  const phase = Math.min(o.phase + 1, o.phases.length);
  const left = r.remaining[o.attacker];
  const low = left <= Math.max(3, Math.ceil(r.pool[o.attacker] * 0.25));
  const order = objectiveOrder(g),
    // In place of the count of flags, which the row beside it shows as well.
    silent = prizeNote(g);
  const tag = `<span class="mode-tag offensive-tag">${order ? `<b class="objective-order ${attacking ? "attack" : "defend"}">${order}</b>` : ""}<small class="${hue(g, o.attacker)}${low ? " low" : ""}">${attacking ? "YOUR" : "ENEMY"} LIVES · ${left}</small>${silent ? `<small class="silent-guns">${silent}</small>` : `<small>${o.lanes ? `${flagsTaken(o)} OF ${g.sectors.length} FLAGS TAKEN` : `PART ${phase} OF ${o.phases.length}`}</small>`}</span>`;
  const chip = (s: Sector, i: number, first = false) => {
    const status = flagStatus(g, i);
    const state = hueState(g, status === "open" ? (s.contested ? "contested" : (s.owner ?? "")) : (s.owner ?? ""));
    const title = `${s.id}${s.name ? " · " + s.name : ""} · ${status === "locked" ? "Locked: take the glowing flags first" : status === "taken" ? "Taken and locked" : s.contested ? "Contested" : s.owner ? `Held by ${name(g.map, s.owner)}` : "Neutral"}`;
    return `<span class="sector flag-sector ${state} ${status}${status === "open" ? " active" : ""}${first ? " lane-start" : ""}" title="${escape(title)}">${s.id}${status === "open" ? "" : padlock}<div class="bar"><i class="${enemyAhead(s.control, viewerOf(g)) ? "redbar" : ""}" style="width:${Math.abs(s.control) * 100}%"></i></div></span>`;
  };
  // Lanes read as files of flags, the attacker's end first.
  if (o.lanes) return tag + o.lanes.map((l, k) => l.flags.map((i, n) => chip(g.sectors[i], i, k > 0 && n === 0)).join("")).join("");
  return tag + g.sectors.map((s, i) => chip(s, i)).join("");
}

// The flag the player stands on, for the capture prompt.
export function offensiveFlagNote(g: Game, s: Sector) {
  const status = flagStatus(g, s);
  return status === "locked" ? "LOCKED · TAKE THE GLOWING FLAGS FIRST" : status === "taken" ? "TAKEN · LOCKED" : undefined;
}

const attackers = (g: Game) => (viewerOf(g) === g.offensive!.attacker ? "You" : "They");
// The end of match line: how far the attack came, not points.
export const offensiveSummary = (g: Game) => {
  const o = g.offensive!;
  if (g.hold) return holdSummary(g);
  // Every flag taken says it all already.
  if (o.result === "taken") return "";
  if (o.lanes) return `${attackers(g)} took ${flagsTaken(o)} of ${g.sectors.length} flags.`;
  return `${attackers(g)} took ${o.phase === 1 ? "1 part" : `${o.phase || "none"}${o.phase ? " parts" : ""}`} of ${o.phases.length}.`;
};

// Banners for a phase falling and for the clock, worded from the player's side.
export class OffensiveNotices {
  private notice = { text: "", until: 0, urgent: false };
  private warned = new Set<string>();
  reset() {
    this.notice = { text: "", until: 0, urgent: false };
    this.warned.clear();
    this.quiet = false;
  }
  event(g: Game, e: Event, now: number) {
    const o = g.offensive;
    if (g.hold || g.orders || g.horde) {
      const told = g.horde ? hordeNotice(g, e) : g.hold ? holdNotice(g, e) : ordersNotice(g, e);
      if (told) this.notice = { text: told.text, until: now + told.ms, urgent: told.urgent };
      return;
    }
    if (e.type === "zeroHour" && e.phase === "whistle" && o) {
      const attacking = g.players[0].team === o.attacker;
      this.notice = {
        text: attacking ? "GO! ATTACK!" : "HERE THEY COME! · DEFEND THE TRENCH",
        until: now + 3500,
        urgent: !attacking,
      };
      return;
    }
    const job = flagJobNews(g, e);
    if (job) this.notice = { text: job.text, until: now + job.ms, urgent: job.urgent };
    if (e.type !== "offensive" || !o) return;
    const attacking = g.players[0].team === o.attacker;
    if (e.phase === "retaken") {
      this.notice = {
        text: `${flagCalls([e.flag])} ${attacking ? "LOST AGAIN" : "TAKEN BACK"} · ${e.lane.toUpperCase()} LANE`,
        until: now + 5000,
        urgent: attacking,
      };
      return;
    }
    if (e.phase === "counterattack") {
      const place = flagCalls([e.flag]);
      this.notice = {
        text: attacking ? `COUNTERATTACK AT ${place} · HOLD YOUR GROUND` : `COUNTERATTACK · DRIVE THEM OUT OF ${place}`,
        until: now + 5000,
        urgent: true,
      };
      return;
    }
    if (e.phase === "taken" && e.lane) {
      const place = flagCalls(e.flags),
        next = e.lane.opens && flagCalls([e.lane.opens]);
      this.notice = {
        text: !next
          ? `${place} ${attacking ? "TAKEN" : "LOST"} · ${e.lane.name.toUpperCase()} LANE ${attacking ? "CLEARED" : "GONE"}`
          : attacking
            ? `${place} TAKEN! · NOW ${(e.lane.opens && flagJobNext(g, e.lane.opens)) ?? `ATTACK ${next}`}`
            : `${place} LOST · TAKE IT BACK OR DEFEND ${next}`,
        until: now + 6000,
        urgent: !attacking,
      };
      return;
    }
    if (e.phase === "taken") {
      const next = e.next === null ? "" : flagCalls(o.phases[e.next].map((i) => g.sectors[i].id));
      this.notice = {
        text:
          e.next === null
            ? attacking
              ? "ALL FLAGS TAKEN!"
              : "ALL FLAGS LOST"
            : attacking
              ? `${flagCalls(e.flags)} TAKEN! · NOW ATTACK ${next}`
              : `FALL BACK · DEFEND ${next}`,
        until: now + 6000,
        urgent: !attacking,
      };
    }
  }
  // The quiet after a flag falls: how long is left to mend and form up.
  private quiet = false;
  private lull(g: Game, now: number) {
    const left = lullLeft(g),
      attacking = g.players[0].team === g.offensive!.attacker,
      ended = this.quiet && !left;
    this.quiet = left > 0;
    if (ended) {
      this.notice = {
        text: attacking ? "GO! ATTACK!" : "HERE THEY COME! · HOLD THE FLAG",
        until: now + 3500,
        urgent: !attacking,
      };
      return true;
    }
    if (!left || now < this.notice.until) return false;
    this.notice = {
      text: attacking ? `WE ATTACK IN ${left} · HEAL AND FORM UP` : `THEY ATTACK IN ${left} · HEAL AND DIG IN`,
      until: now + 200,
      urgent: false,
    };
    return true;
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
        ? { text: `ATTACK STARTS IN ${left} · STAY IN THE TRENCH`, until: now + 200, urgent: false }
        : { text: `TAKE COVER · SHELLING ENDS IN ${left}`, until: now + 200, urgent: true };
      return true;
    }
    const b = activeBarrage(g);
    if (b?.barrage.kind === "bombard" && b.barrage.phase > 0) {
      const left = clock(Math.max(0, b.barrage.end - g.tick)).replace(/^00:/, "0:");
      this.notice = attacking
        ? {
            text: b.firing ? `NEXT ATTACK IN ${left} · GET READY` : "NEXT ATTACK SOON · GET READY",
            until: now + 200,
            urgent: false,
          }
        : { text: `TAKE COVER · SHELLING ENDS IN ${left}`, until: now + 200, urgent: true };
      return true;
    }
    if (b?.barrage.kind === "creep" && g.tick >= z.at + 90) {
      const me = g.players[0],
        ahead = me.hp > 0 && me.x * attackSign(o.attacker) > b.near - zeroHourRules.followGap * 0.5;
      this.notice = attacking
        ? {
            text: !b.firing
              ? "NEXT ATTACK SOON · GET READY"
              : ahead
                ? "GET BACK! · OUR SHELLS ARE LANDING HERE"
                : "FOLLOW BEHIND OUR SHELLS",
            until: now + 200,
            urgent: ahead,
          }
        : { text: "TAKE COVER · ENEMY BEHIND THE SHELLS", until: now + 200, urgent: true };
      return true;
    }
    return false;
  }
  // A minute and then ten seconds before the clock runs out.
  tick(g: Game, now: number) {
    const o = g.offensive;
    if ((!o && !g.orders) || g.phase !== "playing") return;
    if (g.hold || g.orders) {
      const text = g.hold ? holdCountdown(g) : ordersCountdown(g);
      if (text) this.notice = { text, until: now + 200, urgent: true };
      return;
    }
    if (!o) return;
    // A phase falling or the whistle keeps its banner up for its time.
    if (this.lull(g, now) || this.quiet) return;
    if (now >= this.notice.until && this.zeroHour(g, now)) return;
    const left = Math.ceil((o.deadline - g.tick) / 30);
    for (const mark of [60, 10]) {
      const key = `${o.deadline}:${mark}`;
      if (left > mark || left <= mark - 3 || this.warned.has(key)) continue;
      this.warned.add(key);
      {
        const attacking = g.players[0].team === o.attacker;
        this.notice = {
          text: `${mark === 60 ? "ONE MINUTE" : "TEN SECONDS"} LEFT · ${attacking ? "TAKE THE FLAGS" : "HOLD ON"}`,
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
