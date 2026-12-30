import { leftPages } from "./save-store";

// Which of the game's pages were left properly: closed, or put in the
// background. src/open-pages.ts takes its note out of localStorage then, but
// Chrome writes localStorage to disk only now and then, up to a minute later
// for a page that writes often. When Chrome on Android was ended 3 s after the
// page was left, the note was back on the next visit: a crash that never was
// (4 times of 4, 30 December 2026). IndexedDB writes at once, so the page says there as well
// that it was left.

/** A mark this old belongs to no note any more. */
const keepMs = 8 * 24 * 3600_000;
/** A browser that takes longer than this to answer is not waited for. */
const patienceMs = 1000;
const shelf = "left";

export interface LeftMarks {
  /** The page was left, or is on screen again. */
  set(id: string, left: boolean): void;
  /** Those of these pages that were left. Never fails: an unknown page was not. */
  among(ids: readonly string[]): Promise<Set<string>>;
}

export class StoredLeftMarks implements LeftMarks {
  /** Opened ahead: a page being hidden has no time to wait for it. */
  private db?: IDBDatabase;
  private readonly opened: Promise<IDBDatabase | undefined>;

  constructor(factory: () => IDBFactory | undefined = () => globalThis.indexedDB) {
    this.opened = new Promise((done) => {
      try {
        const asked = factory()!.open(leftPages, 1);
        asked.onupgradeneeded = () => asked.result.createObjectStore(shelf);
        asked.onsuccess = () => {
          this.db = asked.result;
          // "Clear site data" in another tab must not wait for this page.
          this.db.onversionchange = () => this.db?.close();
          done(this.db);
        };
        asked.onerror = () => done(undefined);
      } catch {
        done(undefined);
      }
    });
  }

  set(id: string, left: boolean) {
    try {
      if (!this.db) return;
      const write = this.db.transaction(shelf, "readwrite"),
        marks = write.objectStore(shelf);
      if (left) marks.put(Date.now(), id);
      else marks.delete(id);
      write.commit?.();
    } catch {
      /* then a page left may count as a crash, as it did before */
    }
  }

  among(ids: readonly string[]): Promise<Set<string>> {
    const none = new Set<string>();
    if (!ids.length) return Promise.resolve(none);
    return Promise.race([
      this.opened.then((db) => (db ? read(db, ids) : none)).catch(() => none),
      new Promise<Set<string>>((done) => setTimeout(() => done(none), patienceMs)),
    ]);
  }
}

function read(db: IDBDatabase, ids: readonly string[]): Promise<Set<string>> {
  return new Promise((done, failed) => {
    const found = new Set<string>(),
      work = db.transaction(shelf, "readwrite"),
      each = work.objectStore(shelf).openCursor();
    each.onsuccess = () => {
      const at = each.result;
      if (!at) return;
      if (ids.includes(String(at.key))) found.add(String(at.key));
      if (!(Date.now() - Number(at.value) < keepMs)) at.delete();
      at.continue();
    };
    work.oncomplete = () => done(found);
    work.onerror = work.onabort = () => failed(work.error);
  });
}
