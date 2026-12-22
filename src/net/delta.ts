// Delta snapshots for any game's wire: send each record's or key's changes
// instead of the whole, and patch nested objects and lists in place.
// Values are compared as compact JSON (numbers to 3 decimals).

export const compactNumber = (_key: string, value: unknown) =>
  typeof value === "number" && !Number.isInteger(value) && Number.isFinite(value) ? Math.round(value * 1000) / 1000 : value;
/** One record's changed fields; "-" lists fields now gone. */
export type FieldChange = { id: number } & { [key: string]: unknown };
/** The last copy of each card or still weapon a room sent, as JSON. */
export class SentCopies {
  private readonly sent = new Map<number, string>();
  changed(id: number, value: unknown) {
    const json = JSON.stringify(value, compactNumber);
    if (this.sent.get(id) === json) return false;
    this.sent.set(id, json);
    return true;
  }
  keepOnly(ids: Set<number>) {
    for (const id of this.sent.keys()) if (!ids.has(id)) this.sent.delete(id);
  }
}
const compactValue = (value: unknown) =>
  typeof value === "number"
    ? compactNumber("", value)
    : value !== null && typeof value === "object"
      ? JSON.stringify(value, compactNumber)
      : value;
/**
 * The fields of each record (by id) a server last sent, so the next
 * snapshot carries only those that changed, and "-" lists the ones now gone.
 * A soldier's position, look and motion change every tick; his timers, poses
 * and actions seldom: at 32 a side, sending only what changed is about half
 * the snapshot.
 */
export class SentFields<T extends { id: number }> {
  private readonly sent = new Map<number, Map<string, unknown>>();
  change(hot: T): FieldChange {
    const fields = hot as unknown as Record<string, unknown>,
      id = hot.id;
    let last = this.sent.get(id);
    if (!last) this.sent.set(id, (last = new Map()));
    const out: FieldChange = { id };
    for (const key in fields) {
      const value = fields[key];
      if (value === undefined || key === "id") continue;
      const compact = compactValue(value);
      if (last.get(key) !== compact) {
        out[key] = value;
        last.set(key, compact);
      }
    }
    const gone: string[] = [];
    for (const key of last.keys())
      if (fields[key] === undefined) {
        gone.push(key);
        last.delete(key);
      }
    if (gone.length) out["-"] = gone;
    return out;
  }
  keepOnly(ids: Set<number>) {
    for (const id of this.sent.keys()) if (!ids.has(id)) this.sent.delete(id);
  }
}
// A change to an object or list a client already holds. "$": -1 for an
// object, or the list's new length; "-": an object's keys now gone; every
// other key holds a new value or, where it is a Patch itself, a change inside.
// Snapshot values never use "$" as a key, so a plain object is always whole.
export type Patch = { $: number; "-"?: string[]; [key: string]: unknown };
const isObject = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object";
export const isPatch = (value: unknown): value is Patch => isObject(value) && !Array.isArray(value) && "$" in value;
/** What turns last into next, both as parsed from the wire; undefined when they match. */
export function patchOf(last: unknown, next: unknown): unknown {
  if (last === next) return undefined;
  if (!isObject(last) || !isObject(next) || Array.isArray(last) !== Array.isArray(next)) return next;
  let changed = false;
  if (Array.isArray(next)) {
    const before = last as unknown as unknown[],
      patch: Patch = { $: next.length };
    for (let i = 0; i < next.length; i++) {
      const inner = i < before.length ? patchOf(before[i], next[i]) : next[i];
      if (inner !== undefined) {
        patch[i] = inner;
        changed = true;
      }
    }
    return changed || before.length !== next.length ? patch : undefined;
  }
  const patch: Patch = { $: -1 },
    gone: string[] = [];
  for (const key in next) {
    const inner = key in last ? patchOf(last[key], next[key]) : next[key];
    if (inner !== undefined) {
      patch[key] = inner;
      changed = true;
    }
  }
  for (const key in last) if (!(key in next)) gone.push(key);
  if (gone.length) patch["-"] = gone;
  return changed || gone.length ? patch : undefined;
}
/** base with patch applied, sharing what it left alone; undefined when base is missing. */
export function applyPatch(base: unknown, patch: unknown): unknown {
  if (!isPatch(patch)) return patch;
  if (!isObject(base) || Array.isArray(base) !== patch.$ >= 0) return undefined;
  const out: Record<string, unknown> = Array.isArray(base) ? (base.slice(0, patch.$) as unknown as Record<string, unknown>) : { ...base };
  for (const key in patch) {
    if (key === "$" || key === "-") continue;
    const value = applyPatch(out[key], patch[key]);
    if (value === undefined) return undefined;
    out[key] = value;
  }
  for (const key of patch["-"] ?? []) delete out[key];
  if (Array.isArray(out) && out.length !== patch.$) return undefined;
  return out;
}
/**
 * Everything in a snapshot but its soldiers and fallen weapons, as last sent.
 * A key that changed goes whole, or as a Patch when that is shorter: a tank
 * moving changes a few of its numbers, and its guns, crew and orders stay put.
 */
export class SentTree {
  private readonly sent = new Map<string, { json: string; value: unknown }>();
  /** partial: rest holds only some of the keys, and one it leaves out is not gone. */
  change(
    rest: Record<string, unknown>,
    partial = false,
  ): { changed: Record<string, unknown>; patch: Record<string, Patch>; gone: string[] } {
    const changed: Record<string, unknown> = {},
      patch: Record<string, Patch> = {},
      gone: string[] = [];
    for (const key in rest) {
      const value = rest[key];
      if (value === undefined) continue;
      const json = JSON.stringify(value, compactNumber),
        last = this.sent.get(key);
      if (last?.json === json) continue;
      const parsed = isObject(value) ? (JSON.parse(json) as unknown) : value;
      this.sent.set(key, { json, value: parsed });
      const inner = last && isObject(parsed) ? patchOf(last.value, parsed) : undefined;
      if (isPatch(inner) && JSON.stringify(inner).length < json.length) patch[key] = inner;
      else changed[key] = value;
    }
    if (partial) return { changed, patch, gone };
    for (const key of this.sent.keys())
      if (rest[key] === undefined) {
        gone.push(key);
        this.sent.delete(key);
      }
    return { changed, patch, gone };
  }
}
