// Capture the flag on the HUD and in the briefing: the flag strip under the
// score, labels over stands, carriers and dropped flags, the carrier's own
// prompt, announcer lines and kill-feed entries. Strings only, so it reads
// game state without touching the DOM.
import { aboveSights } from "./objective-markers";
import { factionFor, factions } from "./loadouts";
import { shownName } from "./soldier-names";
import { carriedFlag, ctfOnly, ctfRules, flagPosition, supportsCtf, type CtfEvent, type CtfFlag } from "./ctf";
import { supportsHold } from "./hold-line";
import { dist, type MapDefinition } from "./map";
import { supportsOrders } from "./orders";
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
export type GameMode = "offensive" | "domination" | "orders" | "ctf" | "hold" | "mission" | "horde";
export function modeChoice(map: MapDefinition, mode: GameMode, query: URLSearchParams) {
  // A battlefield laid out for capture the flag alone offers nothing else.
  if (ctfOnly(map) || map.horde) return "";
  const modes: [GameMode, string, string][] = [];
  if (map.offensive)
    modes.push([
      "offensive",
      "Attack and defend",
      map.offensive.lanes
        ? `Take or defend the flags, in ${map.offensive.lanes.length} lanes`
        : map.offensive.phases.length > 1
          ? `Take or defend the flags, in ${map.offensive.phases.length} parts`
          : "Take or defend the flags",
    ]);
  if (supportsHold(map)) modes.push(["hold", "Hold the Line", "Survive ten waves"]);
  if (map.offensive || supportsCtf(map)) modes.push(["domination", "Domination", "Hold more flags than the enemy"]);
  if (supportsOrders(map)) modes.push(["orders", "Changing Orders", "Hold, raid, defend. Win three orders of five"]);
  if (supportsCtf(map))
    modes.push(["ctf", "Capture the flag", `Steal their flag. First to ${map.ctfCaptureLimit ?? ctfRules.captureLimit}`]);
  const mission = missionOf(map);
  if (mission && !modes.length) modes.push(["domination", "Domination", "Hold more flags than the enemy"]);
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

export function ctfBrief(g: Pick<Game, "map">): string[] {
  const limit = g.map.ctfCaptureLimit ?? ctfRules.captureLimit;
  return [
    `<b>Win</b> Bring home ${limit} enemy flags before they bring home ${limit} of yours.`,
    "<b>First</b> Run to an enemy flag, pick it up and bring it home. You can't shoot while you carry it, so stay with friends.",
    "<b>Lose</b> The side with fewer flags after eight minutes loses. Touch your own dropped flag to send it home.",
  ];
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
    const title = `${f.id} · ${teamName(g, f.team)} flag · ${f.state === "home" ? "on its stand" : f.state === "carried" ? "carried" : f.state === "dropped" ? "dropped, returning" : "on its way back"}`;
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
// Nearer to one another than `apart` metres, two labels cover each other from across the field.
export const flagLabelHeight = { home: 5.2, carried: 3.9, apart: 12 };

// A line under the "deploying" card on every deploy: which mode this is and
// what to do in it, coloured as the flags are.
export function ctfDeployLine(g: Game) {
  const own = hue(g, g.localPlayer.team),
    enemy = own === "blue" ? "red" : "blue";
  return `<em class="mode-line"><b>⚑ CAPTURE THE FLAG</b> Steal a <i class="${enemy}">⚑ ${enemy === "red" ? "red" : "blue"} flag</i>, bring it <i class="${own}">HOME</i> · Guard your <i class="${own}">⚑ ${own === "blue" ? "blue" : "red"} flag${g.ctf && g.ctf.flags.length > 2 ? "s" : ""}</i> · First to ${g.scoreLimit ?? ctfRules.captureLimit}</em>`;
}

// Screen labels: stands with a flag on them, your drop point, every carrier and
// every dropped flag. A carried flag stands out over any trench line.
export function ctfLabels(
  g: Game,
  project: (p: V3) => { x: number; y: number; z: number },
  viewer: Soldier,
  view?: { width: number; height: number },
) {
  const ctf = g.ctf!;
  const label = (at: V3, height: number, cls: string, text: string, aria: string, wanted = false) => {
    let v = project({ x: at.x, y: at.y + height, z: at.z });
    if (wanted && view) v = aboveSights(v, view.width, view.height);
    return v.z > 0
      ? `<div class="objective ctf-label ${cls}" aria-label="${escape(aria)}" style="left:${v.x}px;top:${v.y}px">${text}<small>${Math.round(dist(viewer, at))}m</small></div>`
      : "";
  };
  const out: string[] = [];
  // Where to bring a flag matters only while his side has one. It stands by his own flag's stand, so its label takes that one's place.
  const drop = ctf.drops[viewer.team],
    bringing = ctf.flags.some((f) => f.team !== viewer.team && f.state === "carried");
  for (const f of ctf.flags) {
    const at = flagPosition(g, f);
    if (!at) continue;
    // Each label says what the flag asks of the viewer: take theirs, guard
    // ours, stop the man running off with ours, escort the man bringing theirs.
    const ours = f.team === viewer.team;
    if (ours && bringing && f.state === "home" && dist(at, drop) < flagLabelHeight.apart) continue;
    if (f.state === "home")
      out.push(
        label(
          at,
          flagLabelHeight.home,
          `${hue(g, f.team)} home${ours ? "" : " wanted"}`,
          `${ours ? "GUARD" : "TAKE"} <b>⚑ ${f.id}</b>`,
          `${ours ? "Your" : "Enemy"} flag ${f.id}`,
          // The one to go for stays in sight when he looks straight at it, across the whole valley.
          !ours,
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
  if (bringing) out.push(label(drop, 3.4, `${hue(g, viewer.team)} drop`, "BRING FLAG HERE", "Bring the flag here"));
  return out;
}

// The carrier's own prompt, or what to do near your own dropped flag.
export function ctfPrompt(g: Game, p: Soldier) {
  if (p.hp <= 0) return "";
  const carried = carriedFlag(g, p);
  if (carried) {
    const drop = g.ctf!.drops[p.team];
    return `<small class="ctf-carrying">RUN THE FLAG HOME · ${Math.round(dist(p, drop))}m</small><small>YOU CAN'T SHOOT</small>`;
  }
  const own = g.ctf!.flags.find((f) => f.team === p.team && f.state === "dropped" && dist(p, f.at!) < 12);
  if (own) return `<small>YOUR FLAG IS DOWN · TOUCH IT TO SEND IT HOME</small>`;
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
        return e.auto ? `Flag ${e.flag} is back home` : `${who} sent flag ${e.flag} home`;
      case "capture":
        return `${teamName(g, other(e.team))} captured flag ${e.flag} · ${g.scores.blue}–${g.scores.red}`;
      case "restock":
        return `Flag ${e.flag} is back`;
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
