import type { FieldContext, LostReport } from "./field-reports";
import { type LeftMarks, StoredLeftMarks } from "./left-marks";
import { saveKeys, type SaveStore } from "./save-store";

// A page the browser kills (out of memory, a crashed tab) or that is closed
// because it hangs can't say so. So a page leaves a note in the browser while
// it is on screen, renews it every few seconds and takes it away when it is
// closed or hidden. The next page to open that finds a note nobody renews
// reports it (kind "lost" in src/field-reports.ts) and throws it away.
//
// A hidden page leaves no note: browsers put background tabs to sleep, and
// that is no crash. The browser may be ended before the note is truly gone, so
// src/left-marks.ts is asked too. A power cut does look like a crash.

export const renewMs = 10_000;
/** A note not renewed for this long belongs to a page that is gone. */
export const goneMs = 3 * renewMs;
/** Older than this it says nothing about today's game. */
const forgetMs = 7 * 24 * 3600_000;
const mostNotes = 5;

type Note = { at: number; stage: LostReport["stage"]; seconds: number; context: FieldContext };
type Notes = Record<string, Note>;
type Store = Pick<SaveStore, "json" | "setJson" | "remove">;

export class OpenPages {
  private readonly id = Math.random().toString(36).slice(2, 10);
  constructor(
    private report: (lost: Omit<LostReport, "kind">) => void,
    private state: () => Omit<Note, "at">,
    private store: Store,
    private now: () => number = Date.now,
    private left: LeftMarks = new StoredLeftMarks(),
  ) {}

  /** This page is on screen. */
  note() {
    this.renew();
    this.left.set(this.id, false);
  }

  private renew() {
    try {
      const notes = this.read();
      notes[this.id] = { ...this.state(), at: this.now() };
      this.write(notes);
    } catch {
      /* the game goes on without it */
    }
  }

  /** This page is closed or hidden: nothing that happens to it now matters. */
  clear() {
    this.left.set(this.id, true);
    const notes = this.read();
    if (!(this.id in notes)) return;
    delete notes[this.id];
    this.write(notes);
  }

  /** Reports the pages that went without a word; true when one may still turn out to be alive. */
  async look(): Promise<boolean> {
    const notes = this.read(),
      now = this.now();
    const gone: [string, Note][] = [];
    let waiting = false,
      changed = false;
    for (const [id, note] of Object.entries(notes)) {
      if (id === this.id) continue;
      const age = now - Number(note?.at);
      if (age >= 0 && age < goneMs) {
        // Another tab's, or that of a page that crashed a moment ago.
        waiting = true;
        continue;
      }
      delete notes[id];
      changed = true;
      if (age >= 0 && age < forgetMs) gone.push([id, note]);
    }
    // Thrown away before the marks are asked, so that no other tab reports them too.
    if (changed) this.write(notes);
    const left = await this.left.among(gone.map(([id]) => id));
    for (const [id, note] of gone) if (!left.has(id)) this.report({ context: note.context, stage: note.stage, seconds: note.seconds });
    return waiting;
  }

  /** Keeps this page's note while it is on screen, and looks for others'. */
  install(page: Window & typeof globalThis = window) {
    const { document } = page;
    let timer: ReturnType<typeof setInterval> | undefined;
    const shown = () => {
      clearInterval(timer);
      timer = undefined;
      if (document.hidden) return this.clear();
      this.note();
      timer = setInterval(() => this.renew(), renewMs);
    };
    const look = async () => {
      if (await this.look()) setTimeout(look, goneMs);
    };
    void look();
    shown();
    document.addEventListener("visibilitychange", shown);
    page.addEventListener("pagehide", () => {
      clearInterval(timer);
      this.clear();
    });
    // Back from the browser's store of left pages.
    page.addEventListener("pageshow", (event) => event.persisted && shown());
  }

  private read(): Notes {
    const notes = this.store.json<Notes>(saveKeys.openPages);
    return notes && typeof notes === "object" && !Array.isArray(notes) ? notes : {};
  }

  private write(notes: Notes) {
    const newest = Object.entries(notes)
      .sort((a, b) => Number(b[1]?.at) - Number(a[1]?.at))
      .slice(0, mostNotes);
    if (newest.length) this.store.setJson(saveKeys.openPages, Object.fromEntries(newest));
    else this.store.remove(saveKeys.openPages);
  }
}

/** The notes of pages that crashed, without those of pages that were left (src/phone/start.ts tells him of the last). */
export async function crashedPages(notes: unknown, left: LeftMarks = new StoredLeftMarks()): Promise<Record<string, unknown>> {
  if (!notes || typeof notes !== "object") return {};
  const ids = Object.keys(notes),
    gone = await left.among(ids);
  return Object.fromEntries(Object.entries(notes).filter(([id]) => !gone.has(id)));
}
