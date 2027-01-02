// The line that leads a newcomer through his first battles (src/first-battle.ts).
import { keyLabel, moveLabel, type ControlSettings } from "../controls";
import type { FirstStep } from "../first-battle";
import { aimName, fireName, inputNames, lookName } from "../input-names";

const key = (name: string) => `<kbd>${name}</kbd>`;

export function firstStepHTML(step: FirstStep | undefined, settings: Pick<ControlSettings, "bindings">, knowsRun = false): string {
  if (!step) return "";
  const touch = !!inputNames.touch && inputNames.pad === inputNames.touch;
  const run = knowsRun ? "" : ` ${key(keyLabel(settings.bindings.sprint))} RUN`;
  // A phone has no room for both: he hears of running on the way to the flag.
  if (step.do === "move") return `${key(moveLabel(settings))} MOVE${touch ? "" : run}`;
  if (step.do === "look") return `${key(lookName())} LOOK AROUND`;
  if (step.do === "turn") return step.again ? `STUCK? TRY ${key("AUTO MOVE")}` : `BLOCKED · ${key(lookName())} TURN`;
  if (step.do === "shoot" && touch && step.next)
    return step.next === "aim"
      ? `ENEMY! TAP ${key(aimName())}`
      : step.next === "onto"
        ? `${key(lookName())} AIM AT HIM`
        : `NOW TAP ${key(fireName())}`;
  if (step.do === "shoot") return `ENEMY! ${key(aimName())} AIM ${key(fireName())} SHOOT`;
  if (step.do === "mask") return `${step.inside ? "YOU ARE IN GAS!" : "GAS NEAR!"} ${key(keyLabel(settings.bindings.mask))} PUT ON MASK`;
  if (step.do === "steal") return `TAKE THEIR FLAG <b>${step.id}</b> · ${step.metres} m${run}`;
  if (step.do === "wait") return `WHEN THE WHISTLE BLOWS, RUN TO FLAG <b>${step.flag.id}</b>`;
  // With the stairs to tell of, the line has no room left on a phone for the key.
  const stair = step.stair ? ` ${step.stair.up ? "UP" : "DOWN"} THE STAIRS` : "";
  return `${step.defend ? "DEFEND" : "TAKE"} FLAG <b>${step.flag.id}</b>${stair} · ${step.metres} m${stair ? "" : run}`;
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
