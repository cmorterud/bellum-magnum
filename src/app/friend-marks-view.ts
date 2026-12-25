// A small blue mark over each friend near the crosshair, and a blue crosshair
// while it rests on one (src/friend-marks.ts says which men).
import { viewDistanceScale } from "../detail-budget";
import { dist } from "../map";
import { FriendMarks } from "../friend-marks";
import type { Renderer } from "../rendering";
import type { Soldier } from "../sim-types";
import type { Game } from "../simulation";
import { sectionViewRules } from "./section-view";

export class FriendMarksView {
  private readonly marks: HTMLElement[] = [];
  private readonly friends = new FriendMarks();
  constructor(
    private readonly parent: HTMLElement,
    private readonly reticle: HTMLElement,
  ) {}

  /** `named`: men who already carry a marker of their own (co-op friends). */
  draw(renderer: Renderer, g: Game, yaw: number, pitch: number, show: boolean, named: (q: Soldier) => boolean) {
    const p = g.localPlayer;
    let shown = 0,
      aimed = false;
    if (show && p.hp > 0 && !p.downed) {
      const eye = renderer.camera.getPosition(),
        section = g.sections[p.id]?.men;
      const ahead = this.friends.ahead(
        g,
        p,
        { x: eye.x, y: eye.y, z: eye.z },
        yaw,
        pitch,
        viewDistanceScale(renderer.camera.camera!.fov),
        (q) =>
          // His own section have their names over them close to.
          named(q) || (!!section?.some((m) => m.id === q.id) && dist(q, p) < sectionViewRules.nameRange),
      );
      aimed = ahead.aimed;
      for (const q of ahead.marked) {
        const at = renderer.projectSoldier(q);
        if (at.z <= 0) continue;
        let el = this.marks[shown];
        if (!el) {
          this.marks[shown] = el = document.createElement("i");
          el.className = "friend-mark";
          el.setAttribute("aria-hidden", "true");
          this.parent.append(el);
        }
        el.hidden = false;
        el.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px) translate(-50%, -100%)`;
        shown++;
      }
    }
    for (let i = shown; i < this.marks.length; i++) this.marks[i].hidden = true;
    this.reticle.classList.toggle("on-friend", aimed);
  }
}
