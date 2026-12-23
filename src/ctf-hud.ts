// Capture the flag on the HUD and in the briefing: the flag strip under the
// score, labels over stands, carriers and dropped flags, the carrier's own
// prompt, announcer lines and kill-feed entries. Strings only, so it reads
// game state without touching the DOM.
import { factionFor, factions } from "./loadouts";
import { shownName } from "./soldier-names";
import { carriedFlag, ctfLayout, ctfOnly, ctfRules, flagPosition, supportsCtf, type CtfEvent, type CtfFlag } from "./ctf";
import { supportsHold } from "./hold-line";
import { dist, type MapDefinition } from "./map";
import { missionBriefs } from "./missions/brief";
import { missionOf } from "./missions/scripts";
import type { Game } from "./simulation";
import type { Event, Soldier, Team } from "./sim-types";
import type { V3 } from "./engine/vec";
import { hue, ownThenEnemy } from "./team-colors";

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const seconds = (ticks: number) => Math.max(0, Math.ceil(ticks / 30));
export const teamName = (g: Pick<Game, "map">, team: Team) => factions[factionFor(g.map, team)].name;
const other = (team: Team): Team => (team === "blue" ? "red" : "blue");

// The modes a map offers, as briefing links: attack and defend where the map
// plans one (src/offensive.ts), domination, and capture the flag where laid out.
export type GameMode = "offensive" | "domination" | "ctf" | "hold" | "mission";
export function modeChoice(map: MapDefinition, mode: GameMode, query: URLSearchParams) {
  // A battlefield laid out for capture the flag alone offers nothing else.
  if (ctfOnly(map)) return "";
  const modes: [GameMode, string, string][] = [];
  if (map.offensive)
    modes.push([
      "offensive",
      "Attack and defend",
      map.offensive.lanes
        ? `${map.offensive.lanes.length} lanes, each on its own · against the clock`
        : map.offensive.phases.length > 1
          ? `${map.offensive.phases.length} phases in order · against the clock`
          : "One line to take · against the clock",
    ]);
  if (supportsHold(map)) modes.push(["hold", "Hold the Line", "You and a few comrades · ten growing waves"]);
  if (map.offensive || supportsCtf(map)) modes.push(["domination", "Domination", "Hold flags to score"]);
  if (supportsCtf(map)) modes.push(["ctf", "Capture the flag", `Three flags a side · first to ${ctfRules.captureLimit}`]);
  const mission = missionOf(map);
  if (mission && !modes.length) modes.push(["domination", "Domination", "Hold flags to score"]);
  if (mission) modes.push(["mission", `Mission: ${missionBriefs[mission].name}`, missionBriefs[mission].players]);
  if (modes.length < 2) return "";
  const fallback = modes[0][0];
  const link = ([id, label, note]: [GameMode, string, string]) => {
    const q = new URLSearchParams(query);
    if (id === fallback) q.delete("mode");
    else q.set("mode", id);
    const content = `<strong>${label}</strong><small>${note}</small>`;
    return id === mode ? `<span aria-current="page">${content}</span>` : `<a href="?${q}">${content}</a>`;
  };
  return `<nav class="mode-choice" aria-label="Game mode">${modes.map(link).join("")}</nav>`;
}

export function ctfBrief(g: Pick<Game, "map">) {
  const layout = ctfLayout(g.map),
    limit = g.map.ctfCaptureLimit ?? ctfRules.captureLimit;
  // One flag a side, standing at home: the capture is at your own stand.
  if (layout && layout.pickups.length === 2) {
    const [a, b] = layout.pickups;
    return `Each side has one flag, standing in its blockhouse. Take the enemy's flag and carry it home to your own stand. Each capture scores one; first to ${limit} wins, or the higher score after eight minutes. Tied at full time, the next capture wins. A carrier holds the flag high in both hands and cannot fire, throw or sprint, so stay close to your own carriers and escort them home; you can ride home in your side's patrol car. The flag falls where its carrier dies. Touch your own dropped flag to return it, or it goes home after ${ctfRules.returnTicks / 30} seconds. A captured flag is back on its stand ${ctfRules.restockTicks / 30} seconds later. ${escape(teamName(g, a.team))}'s flag is ${a.id}, ${escape(teamName(g, b.team))}'s ${b.id}.`;
  }
  return `Cross no-man's land, take an enemy flag from any of its three pickup points and carry it back to your own drop point. Each capture scores one; first to ${ctfRules.captureLimit} wins, or the higher score after eight minutes. Tied at full time, the next capture wins. A carrier holds the flag high in both hands and cannot fire, throw or sprint, so stay close to your own carriers and escort them home; you can still mantle with it. The flag falls where its carrier dies. Touch your own dropped flag to return it, or it goes home after ${ctfRules.returnTicks / 30} seconds; a teammate can pick up a dropped enemy flag. An emptied pickup point restocks ${ctfRules.restockTicks / 30} seconds after a capture. With two minutes left, or once a side has four captures, each side gets a limited pool of reinforcements; a side with nobody standing and none left loses. ${escape(teamName(g, "blue"))} flags are A–C, ${escape(teamName(g, "red"))} flags D–F.`;
}

// The flag strip under the score: each side's three flags and what became of them.
export function ctfStrip(g: Game) {
  const ctf = g.ctf!;
  const tag = ctf.overtime
    ? `<span class="mode-tag">OVERTIME<small>NEXT CAPTURE WINS</small></span>`
    : `<span class="mode-tag ctf-mode"><b>⚑</b> CAPTURE THE FLAG<small>FIRST TO ${g.scoreLimit} CAPTURES</small></span>`;
  const chip = (f: CtfFlag) => {
    const note =
      f.state === "carried"
        ? "⚑"
        : f.state === "dropped"
          ? seconds(ctfRules.returnTicks - (g.tick - f.since)) + "s"
          : f.state === "restocking"
            ? seconds(ctfRules.restockTicks - (g.tick - f.since)) + "s"
            : "";
    const title = `${f.id} · ${teamName(g, f.team)} flag · ${f.state === "home" ? "on its stand" : f.state === "carried" ? "carried" : f.state === "dropped" ? "dropped, returning" : "restocking"}`;
    return `<span class="sector ctf-flag ${hue(g, f.team)} ${f.state}" title="${escape(title)}">${f.id}<small>${note || "⚑"}</small></span>`;
  };
  const side = (team: Team) =>
    ctf.flags
      .filter((f) => f.team === team)
      .map(chip)
      .join("");
  const [own, enemy] = ownThenEnemy(g);
  return `${side(own)}${tag}${side(enemy)}`;
}

// Label heights over the ground: above the top of a flag on its stand, and of
// one held high by a carrier (src/flag-carry.ts).
export const flagLabelHeight = { home: 5.2, carried: 3.9 };

// A line under the "deploying" card on every deploy: which mode this is and
// what to do in it, coloured as the flags are.
export function ctfDeployLine(g: Game) {
  const own = hue(g, g.localPlayer.team),
    enemy = own === "blue" ? "red" : "blue";
  return `<em class="mode-line"><b>⚑ CAPTURE THE FLAG</b> Take a <i class="${enemy}">⚑ ${enemy === "red" ? "red" : "blue"} flag</i>, carry it to your <i class="${own}">DROP</i> point · Guard your <i class="${own}">⚑ ${own === "blue" ? "blue" : "red"} flag${g.ctf && g.ctf.flags.length > 2 ? "s" : ""}</i> · First to ${g.scoreLimit ?? ctfRules.captureLimit}</em>`;
}

// Screen labels: stands with a flag on them, your drop point, every carrier and
// every dropped flag. A carried flag stands out over any trench line.
export function ctfLabels(g: Game, project: (p: V3) => { x: number; y: number; z: number }, viewer: Soldier) {
  const ctf = g.ctf!;
  const label = (at: V3, height: number, cls: string, text: string, aria: string) => {
    const v = project({ x: at.x, y: at.y + height, z: at.z });
    return v.z > 0
      ? `<div class="objective ctf-label ${cls}" aria-label="${escape(aria)}" style="left:${v.x}px;top:${v.y}px">${text}<small>${Math.round(dist(viewer, at))}m</small></div>`
      : "";
  };
  const out: string[] = [];
  for (const f of ctf.flags) {
    const at = flagPosition(g, f);
    if (!at) continue;
    // Each label says what the flag asks of the viewer: take theirs, guard
    // ours, stop the man running off with ours, escort the man bringing theirs.
    const ours = f.team === viewer.team;
    if (f.state === "home")
      out.push(
        label(
          at,
          flagLabelHeight.home,
          `${hue(g, f.team)} home`,
          `${ours ? "GUARD" : "TAKE"} <b>⚑ ${f.id}</b>`,
          `${ours ? "Your" : "Enemy"} flag ${f.id}`,
        ),
      );
    else if (f.state === "dropped")
      out.push(
        label(
          at,
          1.6,
          `${hue(g, f.team)} dropped`,
          `${ours ? "RETURN" : "PICK UP"} <b>⚑ ${f.id}</b> · ${seconds(ctfRules.returnTicks - (g.tick - f.since))}s`,
          `Dropped flag ${f.id}`,
        ),
      );
    else if (f.carrier !== viewer.id)
      out.push(
        label(
          at,
          flagLabelHeight.carried,
          `${hue(g, f.team)} carried`,
          `${ours ? "STOP" : "ESCORT"} <b>⚑ ${f.id}</b>`,
          `Flag ${f.id} carrier`,
        ),
      );
  }
  const drop = ctf.drops[viewer.team];
  out.push(label(drop, 3.4, `${hue(g, viewer.team)} drop`, "DROP", "Your drop point"));
  return out;
}

// The carrier's own prompt, or what to do near your own dropped flag.
export function ctfPrompt(g: Game, p: Soldier) {
  if (p.hp <= 0) return "";
  const carried = carriedFlag(g, p);
  if (carried) {
    const drop = g.ctf!.drops[p.team];
    return `<small class="ctf-carrying">YOU HAVE FLAG ${carried.id} · TAKE IT TO YOUR DROP POINT · ${Math.round(dist(p, drop))}m</small><small>BOTH HANDS ON THE FLAG · NO WEAPON · NO SPRINT</small>`;
  }
  const own = g.ctf!.flags.find((f) => f.team === p.team && f.state === "dropped" && dist(p, f.at!) < 12);
  if (own) return `<small>YOUR FLAG ${own.id} IS DOWN · TOUCH IT TO RETURN IT</small>`;
  return "";
}

interface Line {
  tick: number;
  text: string;
  team: Team;
  personal: boolean;
}
// Announcer lines and kill-feed entries from flag events.
export class CtfAnnouncer {
  private lines: Line[] = [];
  reset() {
    this.lines = [];
  }
  event(g: Game, e: Event) {
    if (e.type !== "flag") return;
    const text = this.describe(g, e);
    if (!text) return;
    const actor = e.actor === undefined ? undefined : g.players[e.actor];
    // Coloured by the side the news is good for.
    const team =
      e.action === "take" || e.action === "pickup" || e.action === "capture"
        ? other(e.team)
        : e.action === "overtime"
          ? g.localPlayer.team
          : e.team;
    this.lines.push({ tick: e.tick, text, team: actor?.team ?? team, personal: e.actor === 0 });
    this.lines = this.lines.slice(-5);
  }
  private describe(g: Game, e: CtfEvent & { tick: number }) {
    const who = e.actor === undefined ? "" : e.actor === g.localPlayerId ? "You" : shownName(g, g.players[e.actor]);
    switch (e.action) {
      case "take":
        return `${who} took the flag at ${e.flag}`;
      case "pickup":
        return `${who} picked up flag ${e.flag}`;
      case "drop":
        return `${who} dropped flag ${e.flag}`;
      case "return":
        return e.auto ? `Flag ${e.flag} returned to its stand` : `${who} returned flag ${e.flag}`;
      case "capture":
        return `${teamName(g, other(e.team))} captured flag ${e.flag} · ${g.scores.blue}–${g.scores.red}`;
      case "restock":
        return `Flag ${e.flag} restocked`;
      case "overtime":
        return "Overtime · the next capture wins";
    }
  }
  // The latest line, for a few seconds, across the middle of the screen.
  notice(g: Game) {
    const line = this.lines.at(-1);
    return line && g.tick - line.tick < 3.5 * 30 ? `<span class="${hue(g, line.team)}">${escape(line.text)}</span>` : "";
  }
  killFeed(g: Game) {
    return this.lines
      .filter((l) => g.tick - l.tick < 6 * 30)
      .reverse()
      .map((l) => `<li class="kill-feed-entry ctf-feed ${hue(g, l.team)}"><span class="feed-action">⚑ ${escape(l.text)}</span></li>`)
      .join("");
  }
}
