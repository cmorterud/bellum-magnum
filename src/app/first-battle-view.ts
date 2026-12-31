// The line that leads a newcomer through his first battles (src/first-battle.ts).
import { keyLabel, moveLabel, type ControlSettings } from "../controls";
import type { FirstStep } from "../first-battle";
import { aimName, fireName } from "../input-names";

const key = (name: string) => `<kbd>${name}</kbd>`;

export function firstStepHTML(step: FirstStep | undefined, settings: Pick<ControlSettings, "bindings">): string {
  if (!step) return "";
  const run = key(keyLabel(settings.bindings.sprint));
  if (step.do === "move") return `${key(moveLabel(settings))} MOVE ${run} RUN`;
  if (step.do === "shoot") return `ENEMY! ${key(aimName())} AIM ${key(fireName())} SHOOT`;
  if (step.do === "mask") return `${step.inside ? "YOU ARE IN GAS!" : "GAS NEAR!"} ${key(keyLabel(settings.bindings.mask))} PUT ON MASK`;
  if (step.do === "steal") return `TAKE THEIR FLAG <b>${step.id}</b> · ${step.metres} m ${run} RUN`;
  if (step.do === "wait") return `WHEN THE WHISTLE BLOWS, RUN TO FLAG <b>${step.flag.id}</b>`;
  // With the stairs to tell of, the line has no room left on a phone for the key.
  const stair = step.stair ? ` ${step.stair.up ? "UP" : "DOWN"} THE STAIRS` : "";
  return `${step.defend ? "DEFEND" : "TAKE"} FLAG <b>${step.flag.id}</b>${stair} · ${step.metres} m${stair ? "" : ` ${run} RUN`}`;
}

export class FirstBattleView {
  readonly root = document.createElement("div");
  private shown = "";
  constructor(column: HTMLElement) {
    this.root.className = "first-step";
    column.prepend(this.root);
  }
  show(html: string) {
    if (html === this.shown) return;
    this.root.innerHTML = this.shown = html;
  }
}
