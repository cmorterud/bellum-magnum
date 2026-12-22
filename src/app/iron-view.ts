// An iron trooper on the page (src/iron-trooper.ts): what is left of the
// player's own plate, the edge of the brow plate over his eyes, what he is
// told of any other, and the clank of each one's stride.
import type { BattleAudio } from "../battle-audio";
import { playIronStep } from "../iron-audio";
import { armoured, ironRules } from "../iron-rules";
import { dist } from "../map";
import type { Event, Soldier } from "../sim-types";
import type { Game } from "../simulation";

export const plateBar = (p: Soldier) =>
  armoured(p)
    ? `<small>STEEL PLATE</small><div class="bar plate-bar"><i style="width:${Math.min(100, (p.plate! / ironRules.plate) * 100)}%"></i></div>`
    : "";

export function ironNotice(g: Pick<Game, "localPlayer" | "localPlayerId">, e: Event): string | undefined {
  if (e.type !== "iron" || e.phase === "hit" || !g.localPlayer) return;
  const own = e.team === g.localPlayer.team;
  if (e.actor === g.localPlayerId) return e.phase === "broken" ? "YOUR PLATE IS GONE" : undefined;
  if (e.phase === "up") return own ? "IRON TROOPER ON YOUR SIDE" : "ENEMY IRON TROOPER · GRENADES, FLAME, OR A BLADE IN THE BACK";
  if (own) return "YOUR SIDE'S IRON TROOPER HAS FALLEN";
  return e.phase === "broken" ? "HIS PLATE IS GONE · FINISH HIM" : "ENEMY IRON TROOPER DOWN";
}

const stride = 1.15;
export class IronView {
  private readonly visor = document.createElement("div");
  private readonly feet = new Map<number, { x: number; z: number; gone: number; left: boolean }>();
  constructor(parent: HTMLElement) {
    this.visor.className = "iron-visor";
    this.visor.hidden = true;
    this.visor.setAttribute("aria-hidden", "true");
    parent.prepend(this.visor);
  }
  draw(g: Game, show: boolean, audio: BattleAudio | null | undefined) {
    this.visor.hidden = !show || !armoured(g.localPlayer);
    for (const p of g.players) {
      if (!armoured(p)) {
        if (this.feet.size) this.feet.delete(p.id);
        continue;
      }
      const f = this.feet.get(p.id);
      if (!f) this.feet.set(p.id, { x: p.x, z: p.z, gone: 0, left: false });
      else {
        const moved = dist(f, p);
        Object.assign(f, { x: p.x, z: p.z });
        // A jump is a new life or a correction, not a stride.
        if (moved < 2) f.gone += moved;
        if (f.gone < stride) continue;
        f.gone %= stride;
        f.left = !f.left;
        const own = p.id === g.localPlayerId;
        if (show && audio && dist(p, g.localPlayer) < 70) playIronStep(audio, own ? null : { x: p.x, y: p.y, z: p.z }, f.left);
      }
    }
  }
}
