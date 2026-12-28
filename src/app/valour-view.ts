// Valour on the page (src/valour.ts): the points as they are earned, the
// banner when a reward comes within reach, the meter, and the line a player
// lays on the ground for a strafing run.
import type { ArtilleryBanner } from "../artillery-prompt";
import type { Vec, V3 } from "../engine/vec";
import type { HudColumns } from "../hud-layout";
import { dist, groundHeight } from "../map";
import { mapTraits } from "../map-traits";
import type { Renderer } from "../rendering";
import type { Event, Soldier } from "../sim-types";
import type { Game } from "../simulation";
import { strafeLine, strafeRules } from "../strafe-path";
import { valourCap, valourOf, valourReady, valourTiers, type ValourDeed } from "../valour";
import { aimName, fireName } from "../input-names";

const deeds: Record<ValourDeed, string> = {
  kill: "ENEMY DOWN",
  defence: "FLAG DEFENDED",
  assist: "ASSIST",
  capture: "FLAG TAKEN",
  rescue: "FRIEND SAVED",
  iron: "ARMOURED SOLDIER BEATEN",
  job: "SQUAD JOB DONE",
};
export const valourViewRules = { popMs: 1800, bannerMs: 4500 };

/** The next reward he is saving for, once he can afford none dearer. */
const nextTier = (g: Game, p: Soldier) => valourTiers(g).find((t) => t.cost > valourOf(p));

export function valourMeter(g: Game, p: Soldier, key: string) {
  if (g.mission || mapTraits(g.map).practice) return "";
  const cap = valourCap(g),
    ready = valourReady(g, p),
    next = nextTier(g, p);
  const marks = valourTiers(g)
    .slice(0, -1)
    .map((t) => `<u style="left:${(t.cost / cap) * 100}%"></u>`)
    .join("");
  const line = ready ? `${key} · ${ready.name.toUpperCase()} READY` : `REWARD ${valourOf(p)} / ${next!.cost} · ${next!.name.toUpperCase()}`;
  return `<small class="valour-line${ready ? " ready" : ""}">${line}</small><div class="bar valour-bar"><i style="width:${(valourOf(p) / cap) * 100}%"></i>${marks}</div>`;
}

/** What a player near a strafing run is told of it. */
export function strafeNotice(g: Pick<Game, "strafes">, e: Event, p: Soldier): string | undefined {
  if (e.type !== "strafe" || e.phase !== "call" || p.hp <= 0) return;
  const run = g.strafes.find((s) => s.id === e.run);
  if (e.team === p.team) return e.actor === p.id ? "PLANE COMING · 3 SECONDS" : undefined;
  const far = run ? dist({ x: run.from.x + run.dir.x * 27, z: run.from.z + run.dir.z * 27 }, p) : dist(e.at, p);
  return far < strafeRules.length ? "ENEMY PLANE · TAKE COVER" : undefined;
}

export class ValourView {
  private readonly pop = document.createElement("div");
  private readonly tip = document.createElement("div");
  private readonly svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  private readonly lane = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
  private readonly tally = new Map<ValourDeed, number>();
  private popUntil = 0;
  private bannerUntil = 0;
  constructor(parent: HTMLElement, columns: Pick<HudColumns, "feedback" | "prompts">) {
    this.pop.className = "valour-pop";
    this.tip.className = "strafe-tip";
    this.svg.classList.add("strafe-lane");
    this.svg.setAttribute("aria-hidden", "true");
    this.svg.append(this.lane);
    this.pop.hidden = this.tip.hidden = true;
    this.svg.style.display = "none";
    parent.append(this.svg);
    columns.feedback.append(this.pop);
    columns.prompts.append(this.tip);
  }
  reset() {
    this.tally.clear();
    this.popUntil = this.bannerUntil = 0;
    this.pop.hidden = true;
  }
  /** Points came in just now, so what they add up to is news. */
  earning(now: number) {
    return now < this.popUntil;
  }
  /** True when this deed brought a new reward within reach. */
  event(g: Game, e: Event, now: number): boolean {
    if (e.type !== "valour" || e.actor !== g.localPlayerId || mapTraits(g.map).practice) return false;
    if (e.phase === "spend") {
      this.bannerUntil = 0;
      return false;
    }
    if (now >= this.popUntil) this.tally.clear();
    this.tally.set(e.deed, (this.tally.get(e.deed) ?? 0) + e.points);
    this.popUntil = now + valourViewRules.popMs;
    const points = [...this.tally.values()].reduce((a, b) => a + b, 0);
    this.pop.textContent = `+${points} · ${[...this.tally.keys()].map((d) => deeds[d]).join(" · ")}`;
    const reached = valourTiers(g).some((t) => e.total >= t.cost && e.total - e.points < t.cost);
    if (reached) this.bannerUntil = now + valourViewRules.bannerMs;
    return reached;
  }
  banner(g: Game, p: Soldier, key: string, now: number): ArtilleryBanner | null {
    const ready = now < this.bannerUntil ? valourReady(g, p) : undefined;
    if (!ready) return null;
    const next = nextTier(g, p);
    return {
      tone: "ready",
      title: `${ready.name.toUpperCase()} EARNED`,
      detail: `${key} · ${ready.kind === "strafe" ? "PICK THE TARGET" : ready.kind === "iron" ? "PUT ON THE ARMOUR" : "TAKE IT"}${next ? `, OR SAVE FOR ${next.kind === "iron" ? "AN" : "A"} ${next.name.toUpperCase()}` : ""}`,
    };
  }
  /** `mark`: the ground he is laying the line on, while he lays it. */
  draw(
    renderer: Renderer,
    g: Game,
    now: number,
    marking: { at: Vec | null; yaw: number; reason: string | null; key: string; instead: string } | undefined,
  ) {
    this.pop.hidden = now >= this.popUntil;
    this.tip.hidden = !marking;
    const mine = g.strafes.find((s) => s.actor === g.localPlayerId && g.tick < s.end);
    const line = marking ? marking.at && strafeLine(marking.at, marking.yaw) : mine;
    if (marking) {
      const text = marking.reason ? marking.reason.toUpperCase() : `${fireName()} · CALL THE PLANE`;
      const tip = `${text}　 ${aimName()} · CANCEL　 ${marking.key} · ${marking.instead.toUpperCase()} INSTEAD`;
      if (this.tip.textContent !== tip) this.tip.textContent = tip;
    }
    const points = line ? laneOutline(renderer, g, line.from, line.dir) : "";
    this.svg.style.display = points ? "" : "none";
    if (!points) return;
    this.lane.setAttribute("points", points);
    this.svg.classList.toggle("refused", !!marking?.reason);
    this.svg.classList.toggle("called", !marking);
  }
}

// The line's outline on the screen, along the ground; the part behind the eye is left off.
function laneOutline(renderer: Renderer, g: Game, from: Vec, dir: Vec) {
  const eye = renderer.camera.getPosition(),
    look = renderer.camera.forward;
  const sides: [string[], string[]] = [[], []];
  const steps = 18;
  for (let i = 0; i <= steps; i++) {
    const u = (i / steps) * strafeRules.length,
      edges = [-1, 1].map((side): V3 => {
        const s = (side * strafeRules.width) / 2,
          x = from.x + dir.x * u - dir.z * s,
          z = from.z + dir.z * u + dir.x * s;
        return { x, y: groundHeight(x, z, g.map) + 0.08, z };
      });
    if (edges.some((p) => (p.x - eye.x) * look.x + (p.y - eye.y) * look.y + (p.z - eye.z) * look.z < 0.6)) continue;
    edges.forEach((p, k) => {
      const at = renderer.project(p);
      sides[k].push(`${at.x.toFixed(1)},${at.y.toFixed(1)}`);
    });
  }
  return sides[0].length > 1 ? [...sides[0], ...sides[1].reverse()].join(" ") : "";
}
