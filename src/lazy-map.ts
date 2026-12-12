// Battlefields built on first use. Generating a battlefield's terrain takes
// from tens of milliseconds to over a second, and every map module used to do
// it on import: opening the page, or picking another map (which reloads it),
// froze for seconds while maps nobody had chosen were laid out.
//
// `lazyMap` returns the map object straight away, holding only its cheap
// "head" fields (id, name). Reading any other field builds the map once and
// copies the result onto the same object, so identity (`map === ypresMap`),
// spreads (`{ ...trenchMap, id: "night-raid" }`) and later writes behave as
// they did for a plain object.
import type { MapDefinition } from "./map";

// Every MapDefinition field. Typed as a Record so a field added to the
// interface but not here fails to compile: a missing key would never build.
const fields: Record<keyof MapDefinition, 0> = {
  id: 0, night: 0, botBrain: 0, modeBrain: 0, name: 0, width: 0, depth: 0, navSpacing: 0, defaultTeamSize: 0, maxTeamSize: 0,
  deployments: 0, tankDepot: 0, ctfLayout: 0, artillery: 0, navalGunfire: 0, gas: 0, flamethrower: 0, era: 0, bells: 0, fort: 0,
  sky: 0, zeppelin: 0, navigationPoints: 0, buildings: 0, streets: 0, coast: 0, canal: 0, playArea: 0, boundary: 0, wireBelts: 0,
  noMansLand: 0, backdrop: 0, layoutWiden: 0, layoutRear: 0, homesHeld: 0, derelicts: 0, scoring: 0, offensive: 0, spawn: 0,
  landmarks: 0, farmland: 0, woodland: 0, sectors: 0, boxes: 0, vegetation: 0, destruction: 0, terrain: 0,
};
const keys = Object.keys(fields) as (keyof MapDefinition)[];

export type MapHead = Pick<MapDefinition, "id" | "name">;
const pending = new WeakSet<MapDefinition>();
const made: MapDefinition[] = [];
const built: string[] = [];
let onBuild: ((id: string, ms: number) => void) | undefined;

/** Called with each battlefield as it is built (`?loadTrace`, tests). */
export function watchMapBuilds(watch: ((id: string, ms: number) => void) | undefined) { onBuild = watch; }
/** Ids of the battlefields built so far, in order (a derived map lists its own id after its base's). */
export const builtMaps = (): readonly string[] => built;
/** Builds every battlefield made so far that is still unbuilt (tests: see src/test-setup.ts). */
export function buildPendingMaps() { for (const map of made) if (pending.has(map)) void map.width; }
/** Whether reading this map's fields would build it. */
export const mapPending = (map: MapDefinition) => pending.has(map);

// Gives an object that had properties deleted fast (in-object) properties
// again: V8 makes an object fast when it becomes a prototype. Battlefields
// are read in the hottest loops (ground height, collision).
function fastProperties<T extends object>(o: T): T {
  function Shape() {}
  Shape.prototype = o;
  void Reflect.construct(Shape, []);
  return o;
}

export function lazyMap(head: MapHead, build: () => MapDefinition): MapDefinition {
  const map = { ...head } as MapDefinition;
  let building = false;
  const materialize = () => {
    if (!pending.has(map)) return;
    if (building) throw new Error(`Battlefield ${head.id} read its own fields while it was being built`);
    building = true;
    const start = performance.now();
    let full: MapDefinition;
    try { full = build(); } finally { building = false; }
    if (full.id !== head.id || full.name !== head.name) throw new Error(`Battlefield ${head.id}'s head does not match what it builds (${full.id}, ${full.name})`);
    for (const key of keys) if (!(key in head)) delete (map as unknown as Record<string, unknown>)[key];
    Object.assign(map, full);
    pending.delete(map);
    fastProperties(map);
    built.push(head.id);
    onBuild?.(head.id, performance.now() - start);
  };
  for (const key of keys) {
    if (key in head) continue;
    Object.defineProperty(map, key, {
      configurable: true,
      enumerable: true,
      get() { materialize(); return (map as unknown as Record<string, unknown>)[key]; },
      set(value: unknown) { materialize(); (map as unknown as Record<string, unknown>)[key] = value; },
    });
  }
  pending.add(map);
  made.push(map);
  return map;
}

/** A value computed on first call, then kept. */
export function once<T>(make: () => T): () => T {
  let made = false, value: T;
  return () => {
    if (!made) { value = make(); made = true; }
    return value;
  };
}
