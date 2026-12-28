import type { SoldierSnapshot } from "../coop/soldier-snapshot";
import { compactCopy, unchanged } from "../net/delta";

// The soldiers of a solo battle on their way from its worker to the page, 30 times a second. Whole,
// a hundred of them made a message of 157 KB, nearly all of it names of fields and what had not
// changed. Chrome lays the contents of so large a message straight into its old memory, where only a
// full garbage collection clears them: two fifths of what those were for. So where each man is goes as
// one array of numbers, and of the rest only what is new.

/** What changes from tick to tick for anyone who moves. Always numbers. */
const moving = ["id", "x", "y", "z", "vx", "vz", "yaw", "pitch"] as const satisfies readonly (keyof SoldierSnapshot)[];
type Rest = { [key: string]: unknown };

export interface PackedSoldiers {
  /** The `moving` fields of each soldier in turn. */
  at: Float64Array<ArrayBuffer>;
  /** By place in the list: his other fields that are new. */
  changed: { [place: number]: Rest };
  /** By place in the list: the fields he no longer has. */
  gone: { [place: number]: string[] };
}

const alwaysSent = new Set<string>(moving);

/** The worker's side: what the page was last told of each soldier. */
export class SoldierPacker {
  private told = new Map<number, Rest>();
  pack(soldiers: readonly SoldierSnapshot[]): PackedSoldiers {
    const at = new Float64Array(soldiers.length * moving.length),
      changed: PackedSoldiers["changed"] = {},
      gone: PackedSoldiers["gone"] = {},
      told = new Map<number, Rest>();
    for (const [place, soldier] of soldiers.entries()) {
      for (let k = 0; k < moving.length; k++) at[place * moving.length + k] = soldier[moving[k]];
      const last = this.told.get(soldier.id) ?? {},
        now = soldier as unknown as Rest;
      told.set(soldier.id, last);
      for (const key in now) {
        const value = now[key];
        if (value === undefined || alwaysSent.has(key) || (key in last && unchanged(last[key], value, false))) continue;
        // A copy: the battle goes on changing its own.
        last[key] = compactCopy(value, false);
        (changed[place] ??= {})[key] = value;
      }
      for (const key in last)
        if (now[key] === undefined) {
          delete last[key];
          (gone[place] ??= []).push(key);
        }
    }
    this.told = told;
    return { at, changed, gone };
  }
}

/** The page's side. Takes every message in the order they were sent. */
export class SoldierUnpacker {
  private known = new Map<number, Rest>();
  unpack({ at, changed, gone }: PackedSoldiers): SoldierSnapshot[] {
    const known = new Map<number, Rest>(),
      out: SoldierSnapshot[] = [];
    for (let place = 0; place * moving.length < at.length; place++) {
      const id = at[place * moving.length];
      let rest = this.known.get(id) ?? {};
      if (changed[place]) rest = { ...rest, ...changed[place] };
      if (gone[place]) rest = Object.fromEntries(Object.entries(rest).filter(([key]) => !gone[place].includes(key)));
      known.set(id, rest);
      const soldier: Rest = { ...rest };
      for (let k = 0; k < moving.length; k++) soldier[moving[k]] = at[place * moving.length + k];
      out.push(soldier as unknown as SoldierSnapshot);
    }
    this.known = known;
    return out;
  }
}
