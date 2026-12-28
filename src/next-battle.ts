// The one battle to offer when a battle alone is over: the same again after a
// defeat, otherwise a planned attack he has yet to see, and once he beats
// easy bots, the normal ones.
import type { LogEntry } from "./career";
import type { Difficulty } from "./sim-types";
import type { Field } from "./site/catalogue";

export interface NextBattle {
  field: Field;
  /** The same battlefield again, right here, without loading anything. */
  again: boolean;
  difficulty: Difficulty;
}

export function nextBattle(o: {
  /** Every battlefield, the big battles first. */
  fields: readonly Field[];
  field: Field;
  won: boolean;
  difficulty: Difficulty;
  /** Newest first, the battle just fought included. */
  log: readonly Pick<LogEntry, "map">[];
}): NextBattle {
  const { fields, field, won, log } = o;
  const difficulty = won && o.difficulty === "recruit" ? "regular" : o.difficulty;
  if (!won) return { field, again: true, difficulty };
  const others = fields.filter((f) => f !== field && f.attacker);
  // Never fought counts as longest ago; between equals, the bigger battle.
  const ago = (f: Field) => {
    const at = log.findIndex((l) => l.map === f.id);
    return at < 0 ? Infinity : at;
  };
  const next = others.reduce<Field | undefined>((best, f) => (best && ago(best) >= ago(f) ? best : f), undefined);
  return next ? { field: next, again: false, difficulty } : { field, again: true, difficulty };
}
