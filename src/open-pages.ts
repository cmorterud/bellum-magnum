import type { FieldContext, LostReport } from "./field-reports";
import { saveKeys, type SaveStore } from "./save-store";

// A page the browser kills (out of memory, a crashed tab) or that is closed
// because it hangs can't say so. So a page leaves a note in the browser while
// it is on screen, renews it every few seconds and takes it away when it is
// closed or hidden. The next page to open that finds a note nobody renews
// reports it (kind "lost" in src/field-reports.ts) and throws it away.
//
// A hidden page leaves no note: browsers put background tabs to sleep, and
// that is no crash. A power cut does look like one.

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
  ) {}

  /** This page is on screen. */
  note() {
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
    const notes = this.read();
    if (!(this.id in notes)) return;
    delete notes[this.id];
    this.write(notes);
  }

  /** Reports the pages that went without a word; true when one may still turn out to be alive. */
  look(): boolean {
    const notes = this.read(),
      now = this.now();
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
      if (age >= 0 && age < forgetMs) this.report({ context: note.context, stage: note.stage, seconds: note.seconds });
    }
    if (changed) this.write(notes);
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
      timer = setInterval(() => this.note(), renewMs);
    };
    const look = () => {
      if (this.look()) setTimeout(look, goneMs);
    };
    look();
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
