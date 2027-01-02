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
import { finish, runSliced, type SliceOptions, type Work } from "./engine/sliced-work";

// Every MapDefinition field. Typed as a Record so a field added to the
// interface but not here fails to compile: a missing key would never build.
const fields: Record<keyof MapDefinition, 0> = {
  id: 0,
  night: 0,
  power: 0,
  reports: 0,
  name: 0,
  width: 0,
  depth: 0,
  navSpacing: 0,
  defaultTeamSize: 0,
  maxTeamSize: 0,
  reinforcementsPerSoldier: 0,
  deployments: 0,
  tankDepot: 0,
  stairways: 0,
  ctfLayout: 0,
  ctfCaptureLimit: 0,
  streams: 0,
  flood: 0,
  pillboxes: 0,
  weaponPickups: 0,
  nests: 0,
  motorcycles: 0,
  slides: 0,
  fieldGuns: 0,
  artillery: 0,
  navalGunfire: 0,
  gas: 0,
  flamethrower: 0,
  era: 0,
  bells: 0,
  fort: 0,
  sky: 0,
  zeppelin: 0,
  navigationPoints: 0,
  buildings: 0,
  streets: 0,
  yards: 0,
  coast: 0,
  canal: 0,
  open: 0,
  playArea: 0,
  boundary: 0,
  wireBelts: 0,
  noMansLand: 0,
  backdrop: 0,
  cutAt: 0,
  layoutWiden: 0,
  layoutRear: 0,
  layoutBend: 0,
  homesHeld: 0,
  derelicts: 0,
  siegeGuns: 0,
  rollingStock: 0,
  mine: 0,
  moment: 0,
  flagJobs: 0,
  captureTicks: 0,
  scoring: 0,
  offensive: 0,
  hold: 0,
  horde: 0,
  ordersLayout: 0,
  orders: 0,
  mission: 0,
  spawn: 0,
  respawnSpots: 0,
  firstLook: 0,
  coveredWays: 0,
  observationPosts: 0,
  landmarks: 0,
  farmland: 0,
  woodland: 0,
  sectors: 0,
  boxes: 0,
  vegetation: 0,
  destruction: 0,
  terrain: 0,
};
const keys = Object.keys(fields) as (keyof MapDefinition)[];

export type MapHead = Pick<MapDefinition, "id" | "name">;
const pending = new WeakSet<MapDefinition>();
const made: MapDefinition[] = [];
const built: string[] = [];
let onBuild: ((id: string, ms: number) => void) | undefined;

/** Called with each battlefield as it is built (`?loadTrace`, tests). */
export function watchMapBuilds(watch: ((id: string, ms: number) => void) | undefined) {
  onBuild = watch;
}
/** Ids of the battlefields built so far, in order (a derived map lists its own id after its base's). */
export const builtMaps = (): readonly string[] => built;
/** Builds every battlefield made so far that is still unbuilt (tests: see src/test-setup.ts). */
export function buildPendingMaps() {
  for (const map of made) if (pending.has(map)) void map.width;
}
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

const drivers = new WeakMap<MapDefinition, () => Work<void>>();
const isWork = (value: unknown): value is Work<MapDefinition> =>
  typeof (value as Work<MapDefinition> | undefined)?.next === "function" &&
  typeof (value as Work<MapDefinition>)[Symbol.iterator] === "function";

/**
 * A battlefield built on first use. `build` returns the map, or a job
 * (src/engine/sliced-work.ts) that yields between its long steps: then `prepareMap`
 * can build it in slices with the page live, and a plain read still builds it
 * at once.
 */
export function lazyMap(head: MapHead, build: () => MapDefinition | Work<MapDefinition>): MapDefinition {
  const map = { ...head } as MapDefinition;
  let start = 0;
  const work = onceWork(function* (): Work<MapDefinition> {
    start = performance.now();
    const made = build();
    return isWork(made) ? yield* made : made;
  });
  const install = (full: MapDefinition) => {
    if (full.id !== head.id || full.name !== head.name)
      throw new Error(`Battlefield ${head.id}'s head does not match what it builds (${full.id}, ${full.name})`);
    for (const key of keys) if (!(key in head)) delete (map as unknown as Record<string, unknown>)[key];
    delete (map as { toJSON?: unknown }).toJSON;
    Object.assign(map, full);
    pending.delete(map);
    fastProperties(map);
    built.push(head.id);
    onBuild?.(head.id, performance.now() - start);
  };
  let reading = false;
  const drive = function* (): Work<void> {
    if (!pending.has(map)) return;
    const full = yield* work();
    if (pending.has(map)) install(full);
  };
  const materialize = () => {
    if (!pending.has(map)) return;
    if (reading) throw new Error(`Battlefield ${head.id} read its own fields while it was being built`);
    reading = true;
    try {
      finish(drive());
    } finally {
      reading = false;
    }
  };
  for (const key of keys) {
    if (key in head) continue;
    Object.defineProperty(map, key, {
      configurable: true,
      enumerable: true,
      get() {
        materialize();
        return (map as unknown as Record<string, unknown>)[key];
      },
      set(value: unknown) {
        materialize();
        (map as unknown as Record<string, unknown>)[key] = value;
      },
    });
  }
  // JSON.stringify lists an object's keys before reading any of them, so an
  // unbuilt map would come out in this file's key order rather than the
  // built map's. The co-op room and its clients hash that text to check they
  // fight on the same battlefield (coopMapRevision): build first, then write.
  Object.defineProperty(map, "toJSON", {
    configurable: true,
    enumerable: false,
    value() {
      materialize();
      return { ...map };
    },
  });
  pending.add(map);
  made.push(map);
  drivers.set(map, drive);
  return map;
}

/** Builds a battlefield as part of another job (a derived map's build); nothing for a built one. */
export function* mapWork(map: MapDefinition): Work<void> {
  const drive = drivers.get(map);
  if (drive) yield* drive();
}
/** Builds a battlefield in short slices with the page live; resolves at once for a built one. */
export async function prepareMap(map: MapDefinition, options: SliceOptions = {}): Promise<void> {
  if (!pending.has(map)) return;
  await runSliced(mapWork(map), options);
}

/**
 * A job run once and shared: every caller's job steps the same run, and later
 * ones get its result straight away. A plain read part-way through a sliced
 * run (finish) carries the same run on to the end.
 */
export function onceWork<T>(make: () => Work<T>): () => Work<T> {
  let running: Work<T> | undefined,
    done = false,
    value: T;
  return function* () {
    while (!done) {
      running ??= make();
      const step = running.next();
      if (step.done) {
        done = true;
        value = step.value;
        running = undefined;
        break;
      }
      yield step.value;
    }
    return value!;
  };
}

/** A value computed on first call, then kept. */
export function once<T>(make: () => T): () => T {
  let made = false,
    value: T;
  return () => {
    if (!made) {
      value = make();
      made = true;
    }
    return value;
  };
}
