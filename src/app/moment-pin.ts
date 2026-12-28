// The mark over the charge of the battlefield's great moment (src/moment-view.ts).
import type { V3 } from "../engine/vec";
import { groundHeight } from "../map";
import { momentMark } from "../moment-view";
import { chargeFor } from "../moments";
import { bearingTo, edgePoint, offScreen } from "../objective-markers";
import type { Renderer } from "../rendering";
import type { Game } from "../simulation";

const inset = { left: 60, right: 90, top: 150, bottom: 170 };

export class MomentPin {
  private readonly root = document.createElement("div");
  private readonly label = document.createElement("span");
  private readonly arrow = document.createElement("i");
  private spot?: V3;
  constructor(parent: HTMLElement) {
    this.root.className = "killer-pin moment-pin";
    this.root.hidden = true;
    // The line on the screen tells a screen reader the same.
    this.root.setAttribute("aria-hidden", "true");
    this.root.append(this.arrow, this.label);
    parent.append(this.root);
  }
  draw(renderer: Renderer, g: Game, show: boolean) {
    const text = show ? momentMark(g) : undefined;
    this.root.hidden = !text;
    if (!text) return;
    const { x: cx, z: cz } = chargeFor(g, g.localPlayer.team);
    if (this.spot?.x !== cx || this.spot.z !== cz) this.spot = { x: cx, y: groundHeight(cx, cz, g.map) + 1.6, z: cz };
    const at = renderer.project(this.spot),
      edge = offScreen(at, innerWidth, innerHeight, inset)
        ? edgePoint(bearingTo(renderer.camera.getPosition(), renderer.camera.forward, this.spot), innerWidth, innerHeight, inset)
        : undefined,
      { x, y } = edge ?? at;
    if (this.label.textContent !== text) this.label.textContent = text;
    this.root.classList.toggle("edge", !!edge);
    this.root.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, ${edge ? "-50%" : "-100%"})`;
    this.arrow.style.transform = edge ? `rotate(${edge.angle.toFixed(3)}rad)` : "";
  }
}
