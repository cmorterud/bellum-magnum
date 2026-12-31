import type { HudColumns } from "../hud-layout";
import type { Renderer } from "../rendering";
import type { Soldier } from "../sim-types";
import type { V3 } from "../engine/vec";
import type { ConnectionStats } from "./client";
import type { SquadMark } from "./squad-marks";
import { saluteVisibleTicks, type RallyPoint, type Snapshot } from "./protocol";

export type LinkQuality = "good" | "fair" | "poor";
// Latency is input sent to input confirmed, so it runs ~30 ms above a plain ping.
export function linkQuality(latencyMs: number | undefined | null, jitterMs = 0, silentMs = 0): LinkQuality {
  if (silentMs > 500 || (latencyMs ?? 0) > 250 || jitterMs > 80) return "poor";
  if ((latencyMs ?? 0) > 150 || jitterMs > 35) return "fair";
  return "good";
}
const ms = (value: number | null | undefined) => (value == null ? "–" : `${Math.round(value)} ms`);

// Height above a tank's hull origin for a crewing teammate's marker.
export const teammateTankRoof = 3.4;
// Another player in the room, as this screen names them.
export type Mate = { seat: number; name: string; ping: number | null; connected: boolean };
/** The other seated players by name; until one is known, "Teammate" when there is one, else "Player 3" and so on. */
export function mates(
  localSeat: number,
  humans: readonly number[],
  connected: readonly boolean[],
  pings: readonly (number | null)[],
  names: (seat: number) => string | undefined = () => undefined,
): Mate[] {
  const others = humans.filter((seat) => seat !== localSeat);
  return others.map((seat) => ({
    seat,
    name: names(seat) ?? (others.length === 1 ? "Teammate" : `Player ${seat + 1}`),
    ping: pings[seat] ?? null,
    connected: !!connected[seat],
  }));
}

/** Every player's connection: one line in the corner, a warning when it degrades. */
export function connectionText(stats: ConnectionStats, others: readonly Mate[]) {
  // What came late because this page was busy says nothing about the connection.
  const jitterMs = stats.pageHeld ? 0 : stats.jitterMs,
    mine = linkQuality(stats.latencyMs, jitterMs, stats.silentMs);
  const theirs = others.map((m) => (m.connected ? linkQuality(m.ping) : "poor"));
  const all = [mine, ...theirs];
  const quality: LinkQuality = all.includes("poor") ? "poor" : all.includes("fair") ? "fair" : "good";
  const line = [`You ${ms(stats.latencyMs)}`, ...others.map((m) => `${m.name} ${m.connected ? ms(m.ping) : "offline"}`)].join(" · ");
  let warning = "";
  const slow = others.find((m, i) => m.connected && theirs[i] === "poor");
  if (stats.silentMs > 500 && Number.isFinite(stats.silentMs)) warning = `No updates for ${(stats.silentMs / 1000).toFixed(1)} s`;
  else if (mine === "poor") warning = jitterMs > 80 ? "Your connection is uneven" : "Your connection is slow";
  else if (slow) warning = `${slow.name}'s connection is slow`;
  return { line, warning, quality };
}
import { beckonDurationTicks, saluteActive } from "./salute";

type MateMarker = { marker: HTMLDivElement; label: HTMLSpanElement; arrow: HTMLElement };

export class CoopHud {
  private root: HTMLElement;
  // One marker per other seat, made as players arrive.
  private markers: MateMarker[] = [];
  private rally = document.createElement("div");
  private rallyLabel = document.createElement("span");
  private rallyArrow = document.createElement("b");
  private link = document.createElement("div");
  private salute = document.createElement("div");
  private ping = document.createElement("div");
  private pingLine = document.createElement("span");
  private pingWarning = document.createElement("b");
  private rec = document.createElement("div");
  // A public battle's vote on removing a player (src/coop/fair-play.ts).
  private voting = document.createElement("div");
  // Squadmates' spots (src/spotting.ts), made as needed.
  private spotMarkers: MateMarker[] = [];

  constructor(root: HTMLElement, columns: Pick<HudColumns, "news" | "prompts">) {
    this.root = root;
    this.rally.id = "coop-rally";
    this.rally.hidden = true;
    this.rally.setAttribute("aria-label", "Teammate regroup point");
    this.rally.append(this.rallyArrow, this.rallyLabel);
    this.link.id = "coop-connection";
    this.salute.id = "coop-salute";
    for (const notice of [this.link, this.salute]) {
      notice.className = "coop-notice";
      notice.hidden = true;
      notice.setAttribute("role", "status");
    }
    this.ping.id = "coop-ping";
    this.ping.hidden = true;
    this.ping.setAttribute("aria-live", "polite");
    this.ping.append(this.pingLine, this.pingWarning);
    this.rec.id = "coop-recording";
    this.rec.hidden = true;
    this.voting.id = "coop-vote";
    this.voting.className = "coop-notice";
    this.voting.hidden = true;
    this.voting.setAttribute("role", "status");
    root.append(this.rally, this.ping, this.rec);
    // Behind a boundary or gas warning, ahead of the news of the battle.
    columns.news.children[1].after(this.link, this.voting);
    columns.prompts.append(this.salute);
  }

  private markerAt(i: number): MateMarker {
    while (this.markers.length <= i) {
      const marker = document.createElement("div"),
        label = document.createElement("span"),
        arrow = document.createElement("b");
      // The first keeps the id the live co-op test looks for.
      if (!this.markers.length) marker.id = "coop-teammate";
      marker.className = "coop-mate";
      marker.hidden = true;
      marker.setAttribute("aria-hidden", "true");
      marker.append(label, arrow);
      this.root.append(marker);
      this.markers.push({ marker, label, arrow });
    }
    return this.markers[i];
  }

  connection(stats: ConnectionStats | undefined, others: readonly Mate[]) {
    this.ping.hidden = !stats;
    if (!stats) return;
    const { line, warning, quality } = connectionText(stats, others);
    if (this.pingLine.textContent !== line) this.pingLine.textContent = line;
    if (this.pingWarning.textContent !== warning) this.pingWarning.textContent = warning;
    this.pingWarning.hidden = !warning;
    if (this.ping.dataset.quality !== quality) this.ping.dataset.quality = quality;
  }

  status(message: string) {
    this.notice(this.link, message);
  }

  /** The running vote's line, or none. */
  vote(line: string | undefined) {
    this.voting.hidden = !line;
    if (line && this.voting.textContent !== line) this.voting.textContent = line;
  }

  private recNoteUntil = 0;
  /** A profile recording for elapsedMs (src/coop/net-profile.ts), or none. */
  recording(elapsedMs: number | undefined) {
    // A new recording takes the last one's note down.
    if (elapsedMs === 0) this.recNoteUntil = 0;
    if (performance.now() < this.recNoteUntil) return;
    this.rec.hidden = elapsedMs === undefined;
    if (elapsedMs === undefined) return;
    const seconds = Math.floor(elapsedMs / 1000);
    const text = `● Profiling ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")} · F9 or the menu saves`;
    if (this.rec.textContent !== text) this.rec.textContent = text;
  }

  /** Says for a few seconds where the profile went. */
  recordingNote(text: string) {
    this.recNoteUntil = performance.now() + 8000;
    this.rec.hidden = false;
    this.rec.textContent = text;
    setTimeout(() => {
      if (performance.now() >= this.recNoteUntil) this.rec.hidden = true;
    }, 8100);
  }

  salutes(tick: number, localSeat: number, salutes: Snapshot["salutes"], active: boolean, others: readonly Mate[]) {
    const mine = salutes[localSeat] ?? -1;
    // The other player who called Hold the line most recently.
    let theirs = -1,
      name = "Teammate";
    for (const m of others)
      if ((salutes[m.seat] ?? -1) > theirs) {
        theirs = salutes[m.seat];
        name = m.name;
      }
    const latest = Math.max(mine, theirs);
    if (!active || latest < 0 || tick - latest > saluteVisibleTicks) {
      this.notice(this.salute, "");
      return;
    }
    const exchanged = Math.min(mine, theirs) >= 0 && Math.abs(mine - theirs) <= saluteVisibleTicks;
    this.notice(
      this.salute,
      exchanged ? "Together · Hold the line!" : latest === mine ? "You · Hold the line!" : `${name} · Hold the line!`,
    );
  }

  // A marker over each other player; shown is false while sights or maps
  // hide them. tank: the one that player crews, if any. Its marker rides on
  // the roof and names it, since the soldier inside can't be seen.
  draw(
    renderer: Renderer,
    player: Soldier,
    others: readonly { mate: Mate; soldier: Soldier; tank?: V3 & { name: string } }[],
    tick: number,
    salutes: Snapshot["salutes"],
    shown: boolean,
  ) {
    others.forEach(({ mate, soldier, tank }, i) => {
      const { marker, label, arrow } = this.markerAt(i);
      marker.hidden = !shown || !mate.connected || soldier.hp <= 0;
      marker.toggleAttribute("data-saluting", !marker.hidden && saluteActive(salutes[mate.seat], tick));
      marker.toggleAttribute("data-tank", !marker.hidden && !!tank);
      if (marker.hidden) return;
      if (tank) {
        const roof = { x: tank.x, y: tank.y + teammateTankRoof, z: tank.z };
        this.positionMarker(renderer, player, roof, renderer.project(roof), marker, label, arrow, `${mate.name} · in the ${tank.name}`);
      } else this.positionMarker(renderer, player, soldier, renderer.projectSoldier(soldier), marker, label, arrow, mate.name);
    });
    for (let i = others.length; i < this.markers.length; i++) this.markers[i].marker.hidden = true;
  }

  /** The squad's marks (src/coop/squad-marks.ts). */
  drawSpots(renderer: Renderer, player: Soldier, spots: readonly SquadMark[]) {
    spots.forEach((spot, i) => {
      let m = this.spotMarkers[i];
      if (!m) {
        m = { marker: document.createElement("div"), label: document.createElement("span"), arrow: document.createElement("b") };
        m.marker.className = "coop-spot";
        m.marker.append(m.arrow, m.label);
        this.root.append(m.marker);
        this.spotMarkers[i] = m;
      }
      m.marker.hidden = false;
      m.marker.toggleAttribute("data-enemy", spot.hostile);
      const at = { ...spot.at, y: spot.at.y + (spot.hostile ? 2.1 : 0.72) };
      this.positionMarker(renderer, player, at, renderer.project(at), m.marker, m.label, m.arrow, spot.text, !spot.hostile);
    });
    for (let i = spots.length; i < this.spotMarkers.length; i++) this.spotMarkers[i].marker.hidden = true;
  }

  drawRally(renderer: Renderer, player: Soldier, point: RallyPoint | null, tick: number) {
    this.rally.hidden = !point;
    if (!point) return;
    const pulse = Math.max(0, (tick - point.tick) / beckonDurationTicks);
    this.rally.toggleAttribute("data-pulsing", pulse < 1);
    if (pulse < 1) this.rally.style.setProperty("--rally-pulse", pulse.toFixed(3));
    const at = { ...point.at, y: point.at.y + 0.72 };
    this.positionMarker(renderer, player, at, renderer.project(at), this.rally, this.rallyLabel, this.rallyArrow, "◆ On me", true);
  }

  private positionMarker(
    renderer: Renderer,
    player: Soldier,
    target: V3,
    projected: V3,
    marker: HTMLElement,
    label: HTMLElement,
    indicator: HTMLElement,
    name: string,
    below = false,
  ) {
    const { x, y, z } = projected;
    const insetX = Math.min(90, innerWidth * 0.2),
      insetY = Math.min(80, innerHeight * 0.2);
    let left = x,
      top = y,
      arrow = "▼";
    if (z <= 0 || x < insetX || x > innerWidth - insetX) {
      const cameraRight = renderer.camera.right;
      const right = z > 0 ? x > innerWidth / 2 : cameraRight.x * (target.x - player.x) + cameraRight.z * (target.z - player.z) >= 0;
      left = right ? innerWidth - insetX : insetX;
      top = innerHeight * 0.44;
      arrow = right ? "▶" : "◀";
    } else if (y < insetY || y > innerHeight - insetY) {
      top = y < insetY ? insetY : innerHeight - insetY;
      arrow = y < insetY ? "▲" : "▼";
    }
    if (!Number.isFinite(left) || !Number.isFinite(top)) {
      marker.hidden = true;
      return;
    }
    const distance = Math.round(Math.hypot(target.x - player.x, target.z - player.z));
    const text = `${name} · ${distance} m`;
    if (label.textContent !== text) label.textContent = text;
    if (indicator.textContent !== arrow) indicator.textContent = arrow;
    marker.style.transform = `translate(${left}px, ${top}px) translate(-50%, ${below ? "0" : "-100%"})`;
  }

  private notice(element: HTMLElement, message: string) {
    element.hidden = !message;
    if (element.textContent !== message) element.textContent = message;
  }
}
