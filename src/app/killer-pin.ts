// A pin on the spot the killing round came from, while you are dead
// (src/combat-feedback.ts has the card). The place is the report's own, fixed
// at the shot: it never follows the killer, and it goes when you deploy.
import { bearingTo, edgePoint, offScreen } from "../objective-markers";
import type { Renderer } from "../rendering";
import type { Game } from "../simulation";
import type { DeathReport } from "../combat-history";

// Clear of the death card on the left, where the window has room beside it.
const margins = () => ({ left: innerWidth > 900 ? 490 : 60, right: 90, top: 200, bottom: 110 });
export const killerPinRules = {
  // The eye is still going down until about here.
  after: 24,
  // Closer than this there is nothing to point at.
  nearest: 4,
};

/** What the pin says, or undefined when this death has no place worth marking. */
export function pinLabel(report: DeathReport | undefined, life: number): string | undefined {
  if (!report?.from || report.life !== life || report.distance === undefined || report.distance < killerPinRules.nearest) return;
  if (report.kind !== "bullet" && report.kind !== "flame") return;
  return `Fired from here · ${Math.round(report.distance)} m`;
}

export class KillerPin {
  private readonly root = document.createElement("div");
  private readonly label = document.createElement("span");
  private readonly arrow = document.createElement("i");
  constructor(parent: HTMLElement) {
    this.root.className = "killer-pin";
    this.root.hidden = true;
    // The death card tells a screen reader the same.
    this.root.setAttribute("aria-hidden", "true");
    this.root.append(this.arrow, this.label);
    parent.append(this.root);
  }
  draw(renderer: Renderer, g: Game, tick: number, show: boolean, watching: boolean) {
    const p = g.localPlayer,
      report = p.lastDeath;
    const text = show && p.hp <= 0 && report && tick - report.tick >= killerPinRules.after ? pinLabel(report, p.deaths) : undefined;
    this.root.hidden = !text;
    if (!text) return;
    const from = report!.from!,
      at = renderer.project(from),
      inset = margins(),
      edge = offScreen(at, innerWidth, innerHeight, inset)
        ? edgePoint(bearingTo(renderer.camera.getPosition(), renderer.camera.forward, from), innerWidth, innerHeight, inset)
        : undefined;
    // From a comrade's side only where it is in view: an arrow would point from him, not from you.
    if (edge && watching) {
      this.root.hidden = true;
      return;
    }
    const { x, y } = edge ?? at;
    if (this.label.textContent !== text) this.label.textContent = text;
    this.root.classList.toggle("edge", !!edge);
    this.root.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, ${edge ? "-50%" : "-100%"})`;
    this.arrow.style.transform = edge ? `rotate(${edge.angle.toFixed(3)}rad)` : "";
  }
}
