import { angleDelta } from "./awareness";
import { combatRules, type DeathReport } from "./combat-history";
import { shownName } from "./soldier-names";
import type { Game } from "./simulation";
import type { Event, Team } from "./sim-types";
import type { V3 } from "./engine/vec";
import { reinforcementCountdown } from "./reinforcement-hud";
import { DeathRecap } from "./death-recap";
import { hue } from "./team-colors";
import { weaponStats, type HitZone } from "./weapon-stats";

// A marksman's kill tells him how far and where: "HEADSHOT · 214 m".
const longShot = (weapon: string | undefined) => {
  if (!weapon) return false;
  const role = weaponStats.find((w) => w.name === weapon)?.role;
  return role === "scoped" || role === "periscope" || /^scoped /i.test(weapon);
};

export type DeathView = { yaw: number; pitch: number; zoom: number };
const clamp = (n: number) => Math.max(0, Math.min(1, n));
const ease = (n: number) => {
  const t = clamp(n);
  return t * t * (3 - 2 * t);
};
const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const damageText = (n: number) => String(Math.round(n * 10) / 10);
const killFeedTicks = 6 * 30,
  killConfirmationTicks = 3 * 30;
type FeedSoldier = { name: string; team: Team };
type FeedDeath = { tick: number; victim: FeedSoldier; killer?: FeedSoldier; cause?: string };

// Where the last round of a killing fight struck.
const zoneText: Record<HitZone, string> = {
  head: "hit in the head",
  chest: "hit in the chest",
  stomach: "hit in the stomach",
  arms: "hit in the arm",
  legs: "hit in the leg",
};
// recap: trusted markup under the damage line (src/death-recap.ts).
// head: trusted markup at the top of the card (the casualty note).
// The countdown line's text, kept apart from the card so the page can update it
// without rebuilding the card (which re-reads it to screen readers).
export const deathCountdownText = (seconds: number, countdown?: string) =>
  countdown ?? `Redeploying in ${Math.max(0, seconds).toFixed(1)}s`;
// `countdown` null leaves the countdown line empty for the page to fill (CombatFeedback.parts).
export function deathCard(report: DeathReport, seconds: number, countdown?: string | null, extra = "", head = "", recap = "") {
  const voluntary = report.kind === "redeploy",
    blast = report.kind === "grenade" || report.kind === "artillery";
  return `<section class="death-card" aria-label="Death report">${head}<small>${voluntary ? "REDEPLOYING" : "KILLED BY"}</small><h2>${escape(report.sourceName)}</h2>${voluntary ? "" : `<p>${escape(report.weapon)}${report.distance !== undefined ? ` · ${blast ? "BLAST" : "DISTANCE"} ${Math.round(report.distance)} m` : ""}</p><div class="death-damage">${damageText(report.damage)} damage · ${report.hits} ${report.hits === 1 ? "hit" : "hits"} from this attacker${report.zone ? ` · ${zoneText[report.zone]}` : ""}</div>${recap}`}<div class="death-countdown">${countdown === null ? "" : escape(deathCountdownText(seconds, countdown))}</div>${extra}</section>`;
}

// All directions and camera targets are frozen from real damage events. The
// controller never reads a killer's current position or changes a command.
export class CombatFeedback {
  private arcs: { tick: number; bearing: number; strength: number }[] = [];
  private notices: { tick: number; text: string }[] = [];
  private deaths: FeedDeath[] = [];
  private lastKill?: { tick: number; name: string; count: number; shot?: string };
  private deathMarker?: { at: V3; expires: number };
  private viewReport?: DeathReport;
  private clearView = false;
  readonly recap = new DeathRecap();
  reset() {
    this.recap.reset();
    this.arcs = [];
    this.notices = [];
    this.deaths = [];
    this.lastKill = undefined;
    this.deathMarker = undefined;
    this.viewReport = undefined;
  }
  event(g: Game, e: Event) {
    this.recap.event(g, e);
    if (e.type === "damage" && e.actor === g.localPlayerId && e.from && e.at && (e.amount ?? 0) > 0 && e.kind !== "redeploy") {
      const dx = e.from.x - e.at.x,
        dz = e.from.z - e.at.z;
      if (Number.isFinite(dx + dz) && Math.hypot(dx, dz) > 0.2) {
        const bearing = Math.atan2(dx, -dz),
          strength = Math.min(1, 0.35 + (e.amount ?? 0) / 35);
        this.arcs = this.arcs.filter((a) => g.tick - a.tick < combatRules.indicatorTicks);
        const old = this.arcs.find((a) => Math.abs(angleDelta(a.bearing, bearing)) < 0.35);
        if (old) Object.assign(old, { tick: e.tick, bearing, strength: Math.max(old.strength, strength) });
        else this.arcs.push({ tick: e.tick, bearing, strength });
        this.arcs = this.arcs.slice(-8);
      }
    }
    if (e.type === "death" && e.actor === g.localPlayerId) {
      this.arcs = [];
      this.viewReport = undefined;
      if (e.report) this.deathMarker = { at: { ...e.report.at }, expires: Infinity };
    }
    if (e.type === "death" && e.report?.kind !== "redeploy") {
      const victim = g.players[e.actor],
        killer = e.killer === undefined ? undefined : g.players[e.killer];
      if (victim) {
        const name = shownName(g, victim);
        this.deaths.push({
          tick: e.tick,
          victim: { name, team: victim.team },
          killer: killer && { name: shownName(g, killer), team: killer.team },
          cause: e.report?.weapon,
        });
        this.deaths = this.deaths.slice(-4);
        if (killer?.id === g.localPlayerId) {
          const count = this.lastKill?.tick === e.tick ? this.lastKill.count + 1 : 1;
          const r = e.report,
            shot =
              r && longShot(r.weapon) && r.distance !== undefined
                ? `${r.zone === "head" ? "HEADSHOT · " : ""}${Math.round(r.distance)} m`
                : undefined;
          this.lastKill = { tick: e.tick, name, count, ...(shot ? { shot } : {}) };
        }
      }
    }
    // Wounding an enemy who goes down, or seeing a comrade patch you up.
    if (e.type === "downed" && e.source === g.localPlayerId && e.actor !== g.localPlayerId) {
      const victim = g.players[e.actor];
      this.notices.push({ tick: e.tick, text: `WOUNDED${victim ? ` · ${shownName(g, victim)}` : ""} · DOWN` });
      this.notices = this.notices.slice(-3);
    }
    if (e.type === "revived" && (e.actor === g.localPlayerId || e.rescuer === g.localPlayerId)) {
      const other = g.players[e.actor === g.localPlayerId ? e.rescuer : e.actor];
      this.notices.push({
        tick: e.tick,
        text:
          e.actor === g.localPlayerId
            ? `BANDAGED BY ${other ? shownName(g, other) : "A COMRADE"}`
            : `YOU SAVED ${other ? shownName(g, other) : "A COMRADE"} · NO REINFORCEMENT LOST`,
      });
      this.notices = this.notices.slice(-3);
    }
    if (e.type === "respawn" && e.actor === g.localPlayerId) {
      this.arcs = [];
      this.viewReport = undefined;
      if (this.deathMarker) this.deathMarker.expires = g.tick + combatRules.deathMarkerTicks;
    }
    if (e.type === "assist" && e.actor === g.localPlayerId) {
      const victim = g.players.find((p) => p.id === e.target);
      this.notices.push({
        tick: e.tick,
        text: `ASSIST · ${damageText(e.damage)} DAMAGE${victim ? ` · ${shownName(g, victim)}` : ""}`,
      });
      this.notices = this.notices.slice(-3);
    }
  }
  marker(g: Game): V3 | undefined {
    return this.deathMarker && g.tick < this.deathMarker.expires ? { ...this.deathMarker.at } : undefined;
  }
  killConfirmation(g: Game): string {
    const kill = this.lastKill;
    if (!kill || g.tick - kill.tick >= killConfirmationTicks) return "";
    return `You killed ${kill.name}${kill.count > 1 ? ` + ${kill.count - 1} more` : kill.shot ? ` · ${kill.shot}` : ""}`;
  }
  killFeed(g: Game): string {
    return this.deaths
      .filter((death) => g.tick - death.tick < killFeedTicks)
      .reverse()
      .map((death) => {
        const { killer, victim, cause } = death;
        const attacker = killer
          ? `<b class="${hue(g, killer.team)}">${escape(killer.name)}</b><span class="feed-action" aria-label="killed">→</span>`
          : "";
        const caption = killer ? "" : `<span class="feed-action">${cause ? escape(cause) : "Died"}</span>`;
        return `<li class="kill-feed-entry ${hue(g, victim.team)}">${attacker}<b class="${hue(g, victim.team)}">${escape(victim.name)}</b>${caption}</li>`;
      })
      .join("");
  }
  camera(g: Game, tick: number, base: { yaw: number; pitch: number }): DeathView | null {
    const p = g.localPlayer,
      r = p.lastDeath,
      age = r ? tick - r.tick : Infinity;
    if (p.hp > 0 || !r || r.life !== p.deaths || !r.from || r.kind === "redeploy" || age >= combatRules.killerViewTicks) return null;
    const dx = r.from.x - r.at.x,
      dz = r.from.z - r.at.z,
      d = Math.hypot(dx, dz);
    if (d < 0.6 || !Number.isFinite(d)) return null;
    if (this.viewReport !== r) {
      this.viewReport = r;
      this.clearView = g.collision.ray({ ...r.at, y: r.at.y + 1.65 }, r.from) >= 0.99;
    }
    const blend = ease(age / 10) * ease((combatRules.killerViewTicks - age) / 15);
    return {
      yaw: base.yaw + angleDelta(base.yaw, Math.atan2(dx, -dz)) * blend,
      pitch: base.pitch + (Math.max(-0.6, Math.min(0.6, Math.atan2(r.from.y - r.at.y - 1.65, d))) - base.pitch) * blend,
      zoom: this.clearView ? blend : 0,
    };
  }
  // An online battle's reports are written on the server, which has no "you":
  // the killer is named as every other line on this screen names them.
  private named(g: Game, report: DeathReport): DeathReport {
    const killer =
      ["redeploy", "fall"].includes(report.kind) || report.source === g.localPlayerId
        ? undefined
        : g.players.find((q) => q.id === report.source);
    return killer ? { ...report, sourceName: shownName(g, killer) } : report;
  }
  // extra: trusted markup added to the foot of the death card (the deploy choice);
  // head: trusted markup at its top (the casualty note).
  html(g: Game, yaw: number, extra = "", head = "") {
    const p = this.parts(g, yaw, extra, head);
    return (
      p.view.replace('<div class="death-countdown"></div>', `<div class="death-countdown">${escape(p.countdown)}</div>`) +
      `<div class="combat-notices" role="status">${p.notices}</div>`
    );
  }
  // The same, in three parts the page applies separately: the arcs and death
  // card (rebuilt only when they change), the countdown text (updated in place,
  // ten times a second) and the notices (a live region that must persist).
  parts(g: Game, yaw: number, extra = "", head = "") {
    const p = g.localPlayer;
    const arcs =
      p.hp > 0
        ? this.arcs
            .filter((a) => g.tick - a.tick < combatRules.indicatorTicks)
            .map(
              (a) =>
                `<svg class="damage-bearing" aria-hidden="true" viewBox="0 0 200 200" style="transform:rotate(${angleDelta(yaw, a.bearing)}rad);opacity:${a.strength * (1 - (g.tick - a.tick) / combatRules.indicatorTicks)}"><path d="M76 20 Q100 8 124 20"/></svg>`,
            )
            .join("")
        : "";
    const dead = p.hp <= 0 && !!p.lastDeath,
      seconds = (p.respawnAt - g.tick) / 30;
    const card = dead ? deathCard(this.named(g, p.lastDeath!), seconds, null, extra, head, this.recap.html(g, p.lastDeath!)) : "";
    const countdown = dead ? deathCountdownText(seconds, g.mission ? "Your friends fight on" : reinforcementCountdown(g, p, seconds)) : "";
    const notices = this.notices
      .filter((n) => g.tick - n.tick < 90)
      .map((n) => `<div class="assist-notice">${escape(n.text)}</div>`)
      .join("");
    return { view: arcs + card, countdown, notices };
  }
}
