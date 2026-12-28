// The mark of a co-op squad's job (src/job-view.ts): on the gun, then on the way home.
import { jobMark } from "../job-view";
import type { Renderer } from "../rendering";
import type { Game } from "../simulation";
import { SpotPin } from "./spot-pin";

export class JobPin extends SpotPin {
  constructor(parent: HTMLElement) {
    super(parent, "moment-pin job-pin");
  }
  draw(renderer: Renderer, g: Game, show: boolean) {
    const mark = show && g.job ? jobMark(g) : undefined;
    this.root.classList.toggle("home", !!mark?.home);
    this.mark(renderer, g, mark);
  }
}
