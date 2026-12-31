// The mark of a flag's job (src/flag-jobs-view.ts): on its place, or over the man at work there.
import { flagJobMark } from "../flag-jobs-view";
import type { Renderer } from "../rendering";
import type { Game } from "../simulation";
import { SpotPin } from "./spot-pin";

export class FlagJobPin extends SpotPin {
  constructor(parent: HTMLElement) {
    super(parent, "moment-pin");
  }
  /** `key` is the one that works. */
  draw(renderer: Renderer, g: Game, show: boolean, key: string) {
    this.mark(renderer, g, show && g.flagJobs ? flagJobMark(g, key) : undefined);
  }
}
