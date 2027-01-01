// The battles to offer when a battle alone is over, won or lost: this one
// again, two battlefields that are fought the same way, and one that is not.
import type { LogEntry } from "./career";
import type { Difficulty } from "./sim-types";
import type { Field, FieldMode } from "./site/catalogue";

export interface NextBattle {
  field: Field;
  mode: FieldMode;
}

/** The mode of this field that plays like the given one; nothing where it has none. Any mission is like any other. */
export const alike = (field: Field, mode: FieldMode) =>
  field.modes.find((m) => (mode.mission ? !!m.mission : !m.mission && m.name === mode.name));

/** What to fight next, the one to suggest first: after a win another battlefield, after a defeat the same again. */
export function nextBattles(o: {
  /** Every battlefield, the big battles first. */
  fields: readonly Field[];
  field: Field;
  mode: FieldMode;
  won: boolean;
  /** Newest first, the battle just fought included. */
  log: readonly Pick<LogEntry, "map">[];
  /** On a weak computer (src/basic-computer.ts, src/slow-build.ts): only the light battlefields, and one of them first after a heavy one. */
  basic?: boolean;
  /** The battle just fought is too much for this phone (src/phone-visit.ts), so it isn't offered again. */
  tooMuch?: boolean;
}): NextBattle[] {
  const { field, mode, log } = o;
  // Never fought counts as longest ago; between equals, the bigger battle.
  const ago = (f: Field) => {
    const at = log.findIndex((l) => l.map === f.id);
    return at < 0 ? log.length : at;
  };
  const others = o.fields.filter((f) => f !== field && (!o.basic || f.weight === "light")).sort((a, b) => ago(b) - ago(a));
  const same = others.flatMap((f) => {
    const m = alike(f, mode);
    return m ? [{ field: f, mode: m }] : [];
  });
  const different = others.filter((f) => !alike(f, mode)).map((f) => ({ field: f, mode: f.modes[0] }));
  // A mode that only this map has is made up with other ways of fighting.
  const away = [...same.slice(0, 2), ...different].slice(0, 3),
    again = { field, mode };
  if (o.tooMuch) return away;
  return o.won || (o.basic && field.weight === "heavy") ? [...away, again] : [again, ...away];
}

/** Whoever beats the easy bots meets the normal ones on the next battlefield. */
export const nextDifficulty = (difficulty: Difficulty, won: boolean, again: boolean): Difficulty =>
  won && !again && difficulty === "recruit" ? "regular" : difficulty;
