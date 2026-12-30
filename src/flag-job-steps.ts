// What every job of a flag does as it goes on (src/flag-jobs.ts): the word
// that somebody has begun, and the pieces that come down with the work.
import { setCoverDamage } from "./destruction";
import type { V3, Vec } from "./engine/vec";
import type { FlagJob, FlagJobEvent } from "./flag-job-state";
import { groundHeight } from "./map";
import type { Game } from "./simulation";

export const tellFlag = (g: Game, j: FlagJob, phase: FlagJobEvent["phase"], actor: number, at?: V3) =>
  g.emit({
    type: "flagJob",
    phase,
    kind: j.kind,
    flag: g.sectors[j.flag].id,
    actor,
    team: actor < 0 ? g.offensive!.attacker : g.players[actor].team,
    ...(at ? { at } : {}),
  });
export function beginFlag(g: Game, j: FlagJob, actor: number) {
  if (!j.by.includes(actor)) j.by.push(actor);
  if (j.begun) return;
  j.begun = true;
  tellFlag(g, j, "begun", actor);
}
/** Brings these boxes down, whatever they are made of. */
export function dropFlagPieces(g: Game, near: Vec, ids: string[], actor: number) {
  const state = g.map.destruction!,
    objects = ids
      .map((id) => state.objects[id])
      .filter((o) => o && o.stage < 2)
      .map((o) => ({ id: o.id, hp: 0, stage: 2 }));
  if (!objects.length) return;
  for (const o of objects) setCoverDamage(g.map, state.objects[o.id], o);
  state.revision++;
  g.applyDestruction(actor, {
    revision: state.revision,
    kind: "barricade",
    at: { x: near.x, y: groundHeight(near.x, near.z, g.map), z: near.z },
    crater: null,
    terrain: [],
    objects,
    patches: [],
  });
}
