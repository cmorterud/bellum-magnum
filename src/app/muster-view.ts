// Who is coming to the player's whistle (src/muster.ts): a mark over every
// called man's head, hollow while he comes up, solid when he is on his place
// or running with the charge.
import { eyeHeightOf } from "../crouch";
import { musterOf, musterPlace } from "../muster";
import type { Renderer } from "../rendering";
import type { Game } from "../simulation";

export class MusterView {
  private readonly marks: HTMLElement[] = [];
  constructor(private readonly parent: HTMLElement) {}
  draw(renderer: Renderer, g: Game, show: boolean) {
    const p = g.localPlayer,
      muster = show && p.hp > 0 ? musterOf(g, p) : undefined,
      charge = show && p.hp > 0 && !muster ? g.charges.active.find((c) => c.actor === p.id) : undefined;
    const men = muster
      ? muster.men.map((m) => ({ id: m.id, up: m.x === undefined || !!musterPlace(g, g.players[m.id])?.there }))
      : (charge?.members ?? []).map((id) => ({ id, up: true }));
    while (this.marks.length < men.length) {
      const el = document.createElement("div");
      el.className = "muster-mark";
      el.setAttribute("aria-hidden", "true");
      this.parent.append(el);
      this.marks.push(el);
    }
    if (!this.marks.length) return;
    const eye = renderer.camera.getPosition(),
      look = renderer.camera.forward;
    this.marks.forEach((el, i) => {
      const q = men[i] && g.players[men[i].id];
      const at = q && q.hp > 0 ? { x: q.x, y: q.y + eyeHeightOf(q) + 0.45, z: q.z } : undefined;
      const ahead = !!at && (at.x - eye.x) * look.x + (at.y - eye.y) * look.y + (at.z - eye.z) * look.z > 0.5;
      el.hidden = !ahead;
      if (!at || !ahead) return;
      const s = renderer.project(at);
      el.classList.toggle("up", men[i].up);
      el.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) translate(-50%, -100%)`;
    });
  }
}
