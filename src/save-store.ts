// Everything the game keeps in this browser, in one place.
//
// Every localStorage key the game uses is listed in `saveKeys` below, with
// what it holds. Code reads and writes through `saveStore`, never through
// localStorage itself (save-store.test.ts checks the source), so:
//
// - a blocked or full storage (private windows, some embeds) never throws
//   into the game: reads give null, writes are dropped;
// - the layout has a version (`saveVersion`, kept under `saveVersionKey`),
//   and `migrateSave` (run by boot.ts before anything reads) brings an older
//   browser's entries up to date. To change how something is stored: add a
//   migration below, bump `saveVersion`, and change the code that reads it;
// - one list says what we keep about a player (for a privacy note, a "forget
//   me" button, moving progress to an account later).
//
// Kept tiny and free of game imports: the landing's boot code loads it.

/** What the entries look like now. Bump with each migration. */
export const saveVersion = 1;
export const saveVersionKey = "bellum-save-version";

/** Every key the game stores, by name. A new key goes here first. */
export const saveKeys = {
  // Settings: what the player chose. Losing them costs a click.
  controls: "sector-control.controls.v1",
  quality: "sector-control-quality",
  // "comic" or "poster", for who chose one (src/look-choice.ts).
  look: "bellum-magnum.look",
  difficulty: "sector-control-difficulty",
  loadout: "sector-control-loadout",
  side: "sector-control-side",
  tanks: "sector-control-tanks",
  rain: "sector-control:rain",
  lastMap: "bellum-last-map",
  landingSound: "bellum-landing-sound",
  squadOpen: "bellum-magnum.squad-open",
  // Whether the graphics chip is a basic one, "basic" or "able" (src/basic-computer.ts).
  chip: "bellum-magnum.chip",
  // Whether a phone is offered only the lighter battles, "weak" or "able" (src/basic-computer.ts).
  phone: "bellum-magnum.phone",
  // "slow" where building a big map showed a slow processor, "able" once it did not (src/slow-build.ts).
  processor: "bellum-magnum.processor",
  // Told that online battles may run slowly here, he went all the same (src/site/light-offer.ts).
  onlineAnyway: "bellum-magnum.online-anyway",
  // Told that a big map may run slowly here, he played it all the same (src/site/heavy-warning.ts).
  heavyAnyway: "bellum-magnum.heavy-anyway",
  // The owner's own browser, left out of who is playing now (worker/playing-page.ts sets it).
  uncounted: "bellum-magnum.uncounted",
  // The Training board name players once typed; boards now use the record's
  // generated name. Listed so a "forget me" still clears old browsers.
  callsign: "sector-control-callsign",
  // Progress: what the player earned. Losing it costs hours.
  career: "sector-control-career",
  // The men of the player's section who lived through the last battle.
  section: "bellum-magnum.section",
  // Class choices: deeds done, and which are picked (src/mastery-record.ts).
  mastery: "bellum-magnum.mastery",
  // Kills with each type of gun, and what is fitted to it (src/fitting-record.ts).
  fittings: "bellum-magnum.fittings",
  // The longest run of Last Trench (src/horde/record.ts).
  lastTrench: "bellum-magnum.last-trench",
  // His week on the shared front, and the line as he last saw it (src/front-record.ts).
  front: "bellum-magnum.front",
  // Set once the server was asked for the safety copy of progress (src/safe-copy.ts).
  safeCopy: "bellum-magnum.safe-copy",
  careerOpen: "sector-control-career-open",
  // The most waves beaten in Hold the Line, by battlefield.
  holdBest: "bellum-magnum.hold-best",
  // The best time at each level of each co-op mission.
  missions: "bellum-magnum.missions",
  // The ride in to the airship has been seen to its end, and may be skipped.
  flownIn: "bellum-magnum.flown-in",
  trainingDone: "sector-control-training-done",
  // Times over the ten stations, from before the shoot house took over the
  // clock. Listed so a "forget me" still clears old browsers.
  trainingTimes: "sector-control-training-times",
  shootHouseTimes: "bellum-magnum.shoot-house-times",
  // Bookkeeping.
  leaderboardPlayer: "sector-control-player",
  carried: "sector-control-carried",
  // Public battles whose players voted this player out, with when each ban ends.
  removedFrom: "bellum-magnum.removed-from",
  // The seat of an online tab that was just closed, for a minute (src/coop/kept-seat.ts).
  keptSeat: "bellum-magnum.kept-seat",
  // The game's pages on screen now, so the next visit can tell that one crashed (src/open-pages.ts).
  openPages: "bellum-magnum.open-pages",
  // When somebody last opened the site and last played here, in seconds: how
  // people are counted without an id (src/visits.ts).
  lastHere: "bellum-magnum.last-here",
  lastPlayed: "bellum-magnum.last-played",
  // How often the question after a battle was asked here, or "done" (src/survey.ts).
  survey: "bellum-magnum.survey",
  saveVersion: saveVersionKey,
} as const;
/** The browser's store of textures the game has drawn (src/kept-pictures.ts): files, not a localStorage key. */
export const savedPictures = "bellum-magnum.pictures";
/** The IndexedDB store of pages that were left properly (src/left-marks.ts). */
export const leftPages = "bellum-magnum.left-pages";
export type SaveKeyName = keyof typeof saveKeys;
export type SaveKey = (typeof saveKeys)[SaveKeyName];

/** Keys made per item: the map editor's drafts, one per battlefield. */
export const savePrefixes = { editorDraft: "map-editor:" } as const;

const known = new Set<string>(Object.values(saveKeys));
/** Whether the game stores this key (a listed key or one under a listed prefix). */
export function isSaveKey(key: string): boolean {
  return known.has(key) || Object.values(savePrefixes).some((p) => key.startsWith(p));
}

type Backing = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/**
 * The browser's storage, made safe: never throws, null when unreadable.
 * Has Storage's getItem/setItem/removeItem, so modules that take a storage
 * (career, onboarding, the training trial) take this.
 */
export class SaveStore {
  constructor(private readonly backing: () => Backing | undefined) {}
  /** False when the browser refuses storage altogether. */
  get available(): boolean {
    try {
      return !!this.backing();
    } catch {
      return false;
    }
  }
  getItem(key: string): string | null {
    try {
      return this.backing()?.getItem(key) ?? null;
    } catch {
      return null;
    }
  }
  setItem(key: string, value: string): void {
    try {
      this.backing()?.setItem(key, value);
    } catch {
      /* blocked or full: the game goes on without it */
    }
  }
  removeItem(key: string): void {
    try {
      this.backing()?.removeItem(key);
    } catch {
      /* blocked */
    }
  }
  get(key: SaveKey): string | null {
    return this.getItem(key);
  }
  set(key: SaveKey, value: string): void {
    this.setItem(key, value);
  }
  remove(key: SaveKey): void {
    this.removeItem(key);
  }
  /** A stored "1"/"0" switch; `fallback` when unset. */
  flag(key: SaveKey, fallback: boolean): boolean {
    const v = this.get(key);
    return v === null ? fallback : v !== "0";
  }
  setFlag(key: SaveKey, on: boolean): void {
    this.set(key, on ? "1" : "0");
  }
  /** Parsed JSON, or undefined when unset or unreadable. */
  json<T = unknown>(key: SaveKey): T | undefined {
    const raw = this.get(key);
    if (raw === null) return undefined;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return undefined;
    }
  }
  setJson(key: SaveKey, value: unknown): void {
    this.set(key, JSON.stringify(value));
  }
}

/** This browser's storage. */
export const saveStore = new SaveStore(() => globalThis.localStorage);

/**
 * One step from version `from` to `from + 1`. Gets the store, changes what it
 * must, and must be safe to run on any browser at that version (entries may
 * be missing or hold anything).
 */
export type SaveMigration = (store: SaveStore) => void;

/**
 * migrations[n] brings version n to n + 1. Version 0 is any browser from
 * before versions (2026-12-18 and earlier): its entries are exactly version 1's,
 * so the step only stamps the version.
 */
export const saveMigrations: readonly SaveMigration[] = [() => {}];

/**
 * Brings this browser's entries to `saveVersion`. A newer version (a browser
 * that ran a later build, then an older one) is left alone. Returns the
 * version the store is at afterwards.
 */
export function migrateSave(
  store: SaveStore = saveStore,
  migrations: readonly SaveMigration[] = saveMigrations,
  target = saveVersion,
): number {
  if (!store.available) return 0;
  const stored = Number(store.getItem(saveVersionKey) ?? 0);
  let version = Number.isInteger(stored) && stored >= 0 ? stored : 0;
  while (version < target && migrations[version]) {
    try {
      migrations[version](store);
    } catch {
      // A step that fails leaves the version where it was: the next visit tries again.
      break;
    }
    version++;
    store.setItem(saveVersionKey, String(version));
  }
  return version;
}

/** Every stored entry the game owns, for a backup or moving to an account. */
export function savedEntries(backing: Pick<Storage, "length" | "key" | "getItem"> | undefined = safeLocal()): Record<string, string> {
  const out: Record<string, string> = {};
  if (!backing) return out;
  try {
    for (let i = 0; i < backing.length; i++) {
      const key = backing.key(i);
      if (key && isSaveKey(key)) out[key] = backing.getItem(key) ?? "";
    }
  } catch {
    /* blocked */
  }
  return out;
}

function safeLocal(): Storage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}
