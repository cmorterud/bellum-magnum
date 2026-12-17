// Bot debug view (?botdebug=1, solo games only): why each bot does what it
// does. A north-up map of the whole field in the corner shows every soldier
// as a dot in his side's colour, a line to the man he is shooting at, a thin
// line to the post the focused bot is making for, and a ring when his nerve
// has gone (orange pinned, violet broken; src/hive-morale.ts). Each flag carries the
// letters of the hive missions on it (A assault, F fix, H hold, R reserve)
// and the storm's stage when one is under way. Under the map, the bot nearest
// the centre of the screen: his mode, target, post, squad mission and the
// last decisions he made (new posts and why, morale, attention, reactions).
//
// The decision log is plain data built from game events, so the headless
// tool tools/bot-decisions.ts prints the same lines for a match.
import type { Game } from "./simulation";
import type { Event, Soldier } from "./sim-types";
import { playArea } from "./map";
import type { Vec } from "./engine/vec";
import { hue } from "./team-colors";

export const botDebugRules = { keep: 12, mapSize: 300, margin: 12 };

export type Decision = { tick: number; text: string };

// One line of the log for an event about a bot, or undefined.
export function decisionLine(g: Pick<Game, "sectors" | "players">, e: Event): { actor: number; text: string } | undefined {
  const any = e as Event & Record<string, unknown>;
  switch (e.type) {
    case "botPosition": {
      const goal = any.goal as Vec;
      return {
        actor: e.actor,
        text: `post for ${any.objective} at ${goal.x.toFixed(0)},${goal.z.toFixed(0)} (${any.reason}${any.capture ? ", capture" : ""}, cover ${Number(any.cover).toFixed(1)})`,
      };
    }
    case "botAttention":
      return { actor: e.actor, text: `${any.phase} #${any.target}` };
    case "combatReaction":
      return { actor: e.actor, text: `reacts: ${any.kind}` };
    case "duck":
      return { actor: e.actor, text: `duck ${any.phase}` };
    case "suppression":
      return { actor: e.actor, text: `suppressed by #${any.source}` };
    case "death":
      return { actor: e.actor, text: `killed${e.killer === undefined ? "" : ` by #${e.killer}`}` };
    case "respawn":
      return { actor: e.actor, text: "redeployed" };
    default:
      // Morale changes (src/hive-morale.ts), where that layer runs.
      if ((e.type as string) === "morale") return { actor: any.actor as number, text: `morale ${any.state} (nerve ${any.nerve})` };
      return undefined;
  }
}

export class BotDecisionLog {
  private readonly lines = new Map<number, Decision[]>();
  private readonly modes = new Map<number, string>();
  observe(g: Game, events: readonly Event[]) {
    for (const e of events) {
      const line = decisionLine(g, e);
      if (line) this.add(line.actor, g.tick, line.text);
    }
    // Mode changes show what the cascade picked, tick by tick.
    for (const p of g.players) {
      if (p.hp <= 0) continue;
      const was = this.modes.get(p.id);
      if (was !== p.mode) {
        this.modes.set(p.id, p.mode);
        if (was !== undefined) this.add(p.id, g.tick, `mode ${p.mode}`);
      }
    }
  }
  private add(id: number, tick: number, text: string) {
    let list = this.lines.get(id);
    if (!list) this.lines.set(id, (list = []));
    list.push({ tick, text });
    if (list.length > botDebugRules.keep) list.shift();
  }
  of(id: number): readonly Decision[] {
    return this.lines.get(id) ?? [];
  }
}

const missionLetter: Record<string, string> = { assault: "A", fix: "F", hold: "H", reserve: "R" };

// What the hive commander has on each flag for a side, as letters.
export function flagMissions(g: Game, team: "blue" | "red") {
  const board = g.picture?.sides[team]?.board;
  const out = new Map<number, string>();
  if (!board) return out;
  for (const m of Object.values(board.missions)) out.set(m.flag, (out.get(m.flag) ?? "") + (missionLetter[m.kind] ?? "?"));
  return out;
}

// A text card for one bot.
export function botCard(g: Game, p: Soldier, log: BotDecisionLog) {
  const target = p.target >= 0 ? g.players.find((q) => q.id === p.target) : undefined;
  const plan = p.villagePlan;
  const squad = g.tactics?.squadOf[p.id];
  const mission = squad === undefined ? undefined : g.picture?.sides[p.team]?.board?.missions[g.tactics!.squads[squad].id];
  const head = [
    `#${p.id} ${p.team} ${p.weapon} · ${p.mode}`,
    `hp ${Math.round(p.hp)} · suppression ${p.suppression.toFixed(2)}${target ? ` · on #${target.id} at ${Math.hypot(target.x - p.x, target.z - p.z).toFixed(0)} m` : ""}`,
    plan
      ? `post ${plan.goal.x.toFixed(0)},${plan.goal.z.toFixed(0)} for ${g.sectors[plan.objective]?.id ?? "?"} · ${Math.hypot(plan.goal.x - p.x, plan.goal.z - p.z).toFixed(0)} m off${plan.capture ? " · capture" : ""}`
      : "no post",
    mission ? `squad ${mission.kind} on ${g.sectors[mission.flag]?.id ?? "?"}` : squad === undefined ? "no squad" : "squad: no mission",
  ];
  const lines = log
    .of(p.id)
    .slice()
    .reverse()
    .map((d) => `${((g.tick - d.tick) / 30).toFixed(1)}s ago · ${d.text}`);
  return [...head, ...lines].join("\n");
}

// The soldier nearest a point on the ground, alive, not the player.
export function nearestBot(g: Game, at: Vec) {
  let best: Soldier | undefined,
    d = Infinity;
  for (const p of g.players) {
    if (p.hp <= 0 || g.humanPlayerIds.includes(p.id)) continue;
    const e = Math.hypot(p.x - at.x, p.z - at.z);
    if (e < d) {
      d = e;
      best = p;
    }
  }
  return best;
}

const moraleRing: Record<string, string> = { pinned: "#f08a24", broken: "#b066ff" };
const colour = (g: Game, team: "blue" | "red") => (hue(g, team) === "blue" ? "#5aa0ff" : "#ff5a5a");

export class BotDebugView {
  readonly root: HTMLDivElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly card: HTMLPreElement;
  readonly log = new BotDecisionLog();
  constructor(parent: HTMLElement) {
    this.root = document.createElement("div");
    this.root.id = "bot-debug";
    this.root.style.cssText =
      "position:fixed;left:8px;top:120px;z-index:1000;background:rgba(10,12,14,.94);color:#dfe6ea;font:11px/1.35 ui-monospace,monospace;padding:6px;border-radius:4px;pointer-events:none;max-width:320px";
    this.canvas = document.createElement("canvas");
    this.canvas.width = this.canvas.height = botDebugRules.mapSize;
    this.canvas.style.cssText = `width:${botDebugRules.mapSize}px;height:${botDebugRules.mapSize}px;display:block`;
    this.card = document.createElement("pre");
    this.card.style.cssText = "margin:6px 0 0;white-space:pre-wrap";
    this.root.append(this.canvas, this.card);
    parent.append(this.root);
  }
  // Every rendered step, with that step's events.
  observe(g: Game) {
    this.log.observe(g, g.events);
  }
  // At the HUD's rate. `focus` is the ground point under the centre of the screen.
  draw(g: Game, focus: Vec) {
    const ctx = this.canvas.getContext("2d");
    if (!ctx) return;
    // Framed on the open flags and the living, with a margin, inside the field.
    const area = playArea(g.map),
      size = botDebugRules.mapSize;
    let x0 = Infinity,
      x1 = -Infinity,
      z0 = Infinity,
      z1 = -Infinity;
    const take = (v: Vec) => {
      x0 = Math.min(x0, v.x);
      x1 = Math.max(x1, v.x);
      z0 = Math.min(z0, v.z);
      z1 = Math.max(z1, v.z);
    };
    for (const s of g.sectors) take(s);
    for (const p of g.players) if (p.hp > 0) take(p);
    const margin = botDebugRules.margin;
    x0 = Math.max(-area.width / 2, x0 - margin);
    x1 = Math.min(area.width / 2, x1 + margin);
    z0 = Math.max(-area.depth / 2, z0 - margin);
    z1 = Math.min(area.depth / 2, z1 + margin);
    const scale = size / Math.max(1, x1 - x0, z1 - z0);
    const cx = (x0 + x1) / 2,
      cz = (z0 + z1) / 2;
    const px = (v: Vec) => [size / 2 + (v.x - cx) * scale, size / 2 + (v.z - cz) * scale] as const;
    ctx.clearRect(0, 0, size, size);
    const missions = { blue: flagMissions(g, "blue"), red: flagMissions(g, "red") };
    const storms = { blue: g.picture?.sides.blue?.board?.storm, red: g.picture?.sides.red?.board?.storm };
    g.sectors.forEach((s, i) => {
      const [x, y] = px(s);
      ctx.fillStyle = s.owner ? colour(g, s.owner) : "#aaa";
      ctx.fillRect(x - 4, y - 4, 8, 8);
      ctx.fillStyle = "#fff";
      ctx.fillText(s.id, x + 6, y + 4);
      let row = 14;
      for (const team of ["blue", "red"] as const) {
        const letters = missions[team].get(i);
        const storm = storms[team]?.flag === i ? ` storm:${storms[team]!.stage}` : "";
        if (!letters && !storm) continue;
        ctx.fillStyle = colour(g, team);
        ctx.fillText(`${letters ?? ""}${storm}`, x + 6, y + row);
        row += 10;
      }
    });
    const focused = nearestBot(g, focus);
    for (const p of g.players) {
      if (p.hp <= 0) continue;
      const [x, y] = px(p);
      if (p.villagePlan && p === focused) {
        const [gx, gy] = px(p.villagePlan.goal);
        ctx.strokeStyle = "rgba(255,255,255,.6)";
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(gx, gy);
        ctx.stroke();
      }
      const target = p.target >= 0 ? g.players.find((q) => q.id === p.target) : undefined;
      if (target) {
        const [tx, ty] = px(target);
        ctx.strokeStyle = p.team === "blue" ? "rgba(90,160,255,.35)" : "rgba(255,90,90,.35)";
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(tx, ty);
        ctx.stroke();
      }
      ctx.fillStyle = colour(g, p.team);
      ctx.beginPath();
      ctx.arc(x, y, p === focused ? 3.5 : 2, 0, Math.PI * 2);
      ctx.fill();
      const ring = moraleRing[p.mode === "Falling back" ? "broken" : p.mode === "Pinned" ? "pinned" : ""];
      if (ring) {
        ctx.strokeStyle = ring;
        ctx.beginPath();
        ctx.arc(x, y, 4.5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    const text = focused ? botCard(g, focused, this.log) : "no bot";
    if (this.card.textContent !== text) this.card.textContent = text;
  }
}
