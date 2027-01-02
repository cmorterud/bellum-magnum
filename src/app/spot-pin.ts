// A mark over a place in the world, or at the screen's edge on the way to it,
// with a line of text: what the great moment's charge and a squad's job use.
import type { Vec, V3 } from "../engine/vec";
import { groundHeight } from "../map";
import { bearingTo, edgePoint, offScreen } from "../objective-markers";
import type { Renderer } from "../rendering";
import type { Game } from "../simulation";

const inset = { left: 60, right: 90, top: 150, bottom: 170 };

export class SpotPin {
  protected readonly root = document.createElement("div");
  private readonly label = document.createElement("span");
  private readonly arrow = document.createElement("i");
  private spot?: V3;
  constructor(parent: HTMLElement, name: string) {
    this.root.className = `killer-pin ${name}`;
    this.root.hidden = true;
    // The line on the screen tells a screen reader the same.
    this.root.setAttribute("aria-hidden", "true");
    this.root.append(this.arrow, this.label);
    parent.append(this.root);
  }
  protected mark(renderer: Renderer, g: Game, mark: { at: Vec; text: string } | undefined) {
    this.root.hidden = !mark;
    if (!mark) return;
    const { x: cx, z: cz, y: floor } = mark.at;
    if (this.spot?.x !== cx || this.spot.z !== cz) this.spot = { x: cx, y: (floor ?? groundHeight(cx, cz, g.map)) + 1.6, z: cz };
    const at = renderer.project(this.spot),
      edge = offScreen(at, innerWidth, innerHeight, inset)
        ? edgePoint(bearingTo(renderer.camera.getPosition(), renderer.camera.forward, this.spot), innerWidth, innerHeight, inset)
        : undefined,
      // Its line stays on the screen: a letter is about 7 px wide.
      half = mark.text.length * 3.7 + 12,
      x = Math.max(half, Math.min(innerWidth - half, (edge ?? at).x)),
      { y } = edge ?? at;
    if (this.label.textContent !== mark.text) this.label.textContent = mark.text;
    this.root.classList.toggle("edge", !!edge);
    this.root.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, ${edge ? "-50%" : "-100%"})`;
    this.arrow.style.transform = edge ? `rotate(${edge.angle.toFixed(3)}rad)` : "";
  }
}
