// Enemies a sniper on your side has hit (src/soldier-classes.ts markRules): a
// red diamond over each, with the distance, while the mark lasts. Only those
// on screen are drawn; the mark is a "there he is", not a radar.
import type { Renderer } from "../rendering";
import type { Soldier } from "../sim-types";
import { markedFor } from "../soldier-classes";

export class MarkHud {
  private readonly markers: { root: HTMLElement; label: HTMLElement }[] = [];
  constructor(private readonly parent: HTMLElement) {}

  draw(renderer: Renderer, player: Soldier, players: readonly Soldier[], tick: number, show: boolean) {
    let shown = 0;
    if (show)
      for (const q of players) {
        if (q.team === player.team || !markedFor(q, player.team, tick)) continue;
        const at = renderer.project({ x: q.x, y: q.y + (q.prone ? 0.9 : 2.1), z: q.z });
        if (at.z <= 0 || at.x < 0 || at.x > innerWidth || at.y < 0 || at.y > innerHeight) continue;
        let m = this.markers[shown];
        if (!m) {
          m = { root: document.createElement("div"), label: document.createElement("span") };
          m.root.className = "coop-spot sniper-mark";
          m.root.toggleAttribute("data-enemy", true);
          m.root.append(m.label);
          this.parent.append(m.root);
          this.markers[shown] = m;
        }
        m.root.hidden = false;
        const text = `◆ ${Math.round(Math.hypot(q.x - player.x, q.z - player.z))} m`;
        if (m.label.textContent !== text) m.label.textContent = text;
        m.root.style.transform = `translate(${at.x}px, ${at.y}px) translate(-50%, -100%)`;
        shown++;
      }
    for (let i = shown; i < this.markers.length; i++) this.markers[i].root.hidden = true;
  }
}
