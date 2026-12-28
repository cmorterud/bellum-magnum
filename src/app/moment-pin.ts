// The mark over the charge of the battlefield's great moment (src/moment-view.ts).
import { momentMark } from "../moment-view";
import { chargeFor } from "../moments";
import type { Renderer } from "../rendering";
import type { Game } from "../simulation";
import { SpotPin } from "./spot-pin";

export class MomentPin extends SpotPin {
  constructor(parent: HTMLElement) {
    super(parent, "moment-pin");
  }
  draw(renderer: Renderer, g: Game, show: boolean) {
    const text = show ? momentMark(g) : undefined;
    this.mark(renderer, g, text ? { at: chargeFor(g, g.localPlayer.team), text } : undefined);
  }
}
