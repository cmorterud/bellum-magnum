// What a soldier's free hands say: a salute or a wave, his answer to an order,
// and how he takes the end of the battle.
import { closeGesture } from "../battle-close";
import { coopGesture } from "../coop/salute";
import type { Snapshot } from "../coop/protocol";
import { sceneNow } from "../phase-scenes";
import type { Soldier } from "../sim-types";
import type { RenderScene } from "./scene";

export function handsOf(g: RenderScene, salutes?: Snapshot["salutes"], rallies?: Snapshot["rallies"]) {
  // A section man's hand goes up to his leader's order as a player's salute does.
  const answers = new Map(Object.values(g.sections).flatMap((s) => (s.answer ? [[s.answer.id, s.answer.tick] as const] : [])));
  // So do the hands of the men a scene shows, one after another.
  const scene = sceneNow(g);
  scene?.cast.forEach((id, i) => answers.set(id, scene.at + 22 + i * 5));
  const own = (p: Soldier, tick: number) => coopGesture(p, tick, answers.get(p.id) ?? salutes?.[p.id], rallies?.[p.id]);
  return {
    /** As he sees his own hands. */
    own,
    seen: (p: Soldier, tick: number) => own(p, tick) ?? closeGesture(g, p, tick),
  };
}
