// What the visitor has picked: battlefield, battle type, side, size, kit and
// conditions. Plain state in the page. Changing any of it repaints the few
// controls that show it and nothing else: no page load, no battlefield built.
// Everything the game remembers between visits is kept under the game's own
// keys (src/save-store.ts), so the two always agree.
import { lightBattle } from "../light-battle";
import { loadoutIds, type Loadout } from "../loadouts";
import { saveKeys, saveStore } from "../save-store";
import type { Difficulty } from "../sim-types";
import { fieldById, fields, firstVisitField, lightSize, modeOf, onlySide, sizeIn, type Field, type ModeId, type Side } from "./catalogue";
import { trialKeys } from "../trial-keys";
import { givenKey } from "../slow-build";

export interface Choices {
  field: Field;
  mode: ModeId;
  side: Side;
  size: number;
  kit: Loadout;
  /** What is picked here for classes and guns (src/mastery-record.ts and src/fitting-record.ts keep it): a change to them is another battle. */
  masteries: string;
  difficulty: Difficulty;
  tanks: boolean;
  rain: boolean;
  /** A raised squad shows on the open squads list. */
  open: boolean;
  /** On a basic computer (src/basic-computer.ts): the smallest battles, until he picks a size. */
  light: boolean;
}
export type Changed = keyof Choices;
const difficulties: readonly Difficulty[] = ["recruit", "regular", "veteran"];
const stored = <T extends string>(value: string | null | undefined, known: readonly T[], fallback: T): T =>
  known.includes(value as T) ? (value as T) : fallback;

type Store = Pick<typeof saveStore, "get" | "set" | "flag">;
export const savedPicks = (store: Pick<Store, "get"> = saveStore) =>
  `${store.get(saveKeys.mastery) ?? ""}${store.get(saveKeys.fittings) ?? ""}`;
const sides = (store: Store): Record<string, string> => {
  try {
    const all = JSON.parse(store.get(saveKeys.side) ?? "{}") as unknown;
    return all && typeof all === "object" ? (all as Record<string, string>) : {};
  } catch {
    return {};
  }
};

export class ChoiceStore {
  readonly now: Choices;
  private listeners = new Set<(changed: ReadonlySet<Changed>) => void>();
  /** Battle type and size picked this visit, by battlefield: going back to one finds them again. */
  private picked = new Map<string, { mode?: ModeId; size?: number }>();

  constructor(
    params = new URLSearchParams(),
    private store: Store = saveStore,
  ) {
    const field = fieldById(params.get("map") ?? (params.has("mode") ? null : store.get(saveKeys.lastMap))) ?? fieldById(firstVisitField)!;
    const side = params.get("side");
    this.now = {
      field,
      mode: modeOf(field, params.get("mode") ?? undefined).id,
      side:
        onlySide(field, modeOf(field, params.get("mode") ?? undefined).id) ??
        (side === "red" || side === "blue" ? side : this.sideAt(field)),
      size: sizeIn(field, modeOf(field, params.get("mode") ?? undefined).id),
      kit: stored(store.get(saveKeys.loadout), loadoutIds as Loadout[], "rifleman"),
      masteries: savedPicks(store),
      difficulty: stored(params.get("difficulty") ?? store.get(saveKeys.difficulty), difficulties, "regular"),
      tanks: params.has("tanks") ? params.get("tanks") !== "0" : store.flag(saveKeys.tanks, true),
      rain: params.has("rain") ? params.get("rain") !== "0" : store.flag(saveKeys.rain, true),
      open: store.get(saveKeys.squadOpen) !== "0",
      light: false,
    };
    this.untouched = !params.has("map") && !params.has("mode") && store.get(saveKeys.lastMap) === null;
  }
  /** Nobody has picked a battlefield here, now or before. */
  private untouched: boolean;

  /** This is a basic computer: smaller battles, and the lightest battlefield for somebody's first. */
  lighten() {
    this.set({ light: true, ...(this.untouched && { field: lightBattle.map }) });
  }

  /** Building the battle showed a processor too slow for the map he was given (src/slow-build.ts). */
  lighterField() {
    if (this.untouched) this.set({ field: lightBattle.map });
  }

  /** The address Play opens. It says when the map is the game's own choice. */
  query(extra?: URLSearchParams) {
    const query = deployQuery(this.now, extra);
    if (this.untouched && query.has("play")) query.set(givenKey, "1");
    return query;
  }

  /** Hears every change until the returned function is called. */
  listen(heard: (changed: ReadonlySet<Changed>) => void) {
    this.listeners.add(heard);
    return () => void this.listeners.delete(heard);
  }

  set(next: Partial<Omit<Choices, "field">> & { field?: string }) {
    if (next.field ?? next.mode ?? next.size) this.untouched = false;
    const before = { ...this.now },
      { field: id, ...rest } = next;
    const field = id === undefined ? undefined : fieldById(id);
    if (field && field !== before.field) {
      const again = this.picked.get(field.id);
      this.now.field = field;
      this.now.mode = again?.mode ?? field.modes[0].id;
      this.now.side = this.sideAt(field);
    }
    Object.assign(this.now, rest);
    const now = this.now;
    now.mode = modeOf(now.field, now.mode).id;
    if (rest.size) {
      const size = now.field.sizes.includes(rest.size) ? rest.size : undefined;
      this.picked.set(now.field.id, { ...this.picked.get(now.field.id), size });
    }
    // Until the visitor picks a size, each mode brings its own.
    now.size = this.picked.get(now.field.id)?.size ?? (now.light ? lightSize(now.field) : sizeIn(now.field, now.mode));
    // A mode played from one side only has it; the side picked for the others comes back with them.
    if (!rest.side) now.side = onlySide(now.field, now.mode) ?? this.sideAt(now.field);
    if (rest.mode) this.picked.set(now.field.id, { ...this.picked.get(now.field.id), mode: now.mode });
    this.remember(rest);
    const changed = new Set((Object.keys(now) as Changed[]).filter((key) => now[key] !== before[key]));
    if (changed.size) for (const heard of [...this.listeners]) heard(changed);
  }

  private sideAt(field: Field): Side {
    return sides(this.store)[field.id] === "red" ? "red" : "blue";
  }

  private remember(rest: Partial<Choices>) {
    const { store, now } = this;
    if (rest.kit) store.set(saveKeys.loadout, rest.kit);
    if (rest.difficulty) store.set(saveKeys.difficulty, rest.difficulty);
    if (rest.tanks !== undefined) store.set(saveKeys.tanks, rest.tanks ? "1" : "0");
    if (rest.rain !== undefined) store.set(saveKeys.rain, rest.rain ? "1" : "0");
    if (rest.open !== undefined) store.set(saveKeys.squadOpen, rest.open ? "1" : "0");
    if (rest.side) {
      const all = sides(store);
      if (rest.side === "blue") delete all[now.field.id];
      else all[now.field.id] = rest.side;
      store.set(saveKeys.side, JSON.stringify(all));
    }
  }
}

/** The address that deploys to a solo battle with these choices. */
export function deployQuery(c: Choices, extra?: URLSearchParams) {
  const query = new URLSearchParams({ map: c.field.id });
  if (c.mode !== "default") query.set("mode", c.mode);
  // On a basic computer an address without a size means the smallest, so there it always says.
  if ((c.light || c.size !== sizeIn(c.field, c.mode)) && c.mode !== "mission") query.set("teamSize", String(c.size));
  // Settings an address can carry through the website to the battle.
  for (const key of ["quality", "view", "tanks", "rain", "chip", "style", ...trialKeys])
    if (extra?.has(key)) query.set(key, extra.get(key)!);
  query.set("play", "1");
  return query;
}
export const fieldIds = fields.map((f) => f.id as string);
