// A battle built behind the website while a visitor reads (src/site/battle-ahead.ts):
// the whole page of it, in a frame nobody sees yet. It is built in small slices so
// the website stays smooth, says nothing to anybody, and does not start by itself.
// Anything that goes wrong in there takes the frame away, and Play then opens the
// battle as it does without one (Cody, 2026-12-30: whatever happens to this, the
// game stays playable).
import { behind } from "./engine/sliced-work";

export const aheadFrame = "battle-ahead";

const framed = typeof window !== "undefined" && window.name === aheadFrame && window.parent !== window,
  // Shown already, and yet a page opens in it: the battle sent the player on.
  shown = framed && !(window.frameElement as HTMLElement | null)?.inert;

export const ahead = {
  /** This page is such a frame, and Play has not been pressed. */
  waiting: framed && !shown,
  /** This page belongs in the whole tab. */
  misplaced: shown,
  /** Settles when Play is pressed; settled on any other page. */
  played: Promise.resolve(),
};

/** What the website calls in the frame. */
export interface BattleAhead {
  /** Play was pressed: the rest at full speed, and the mouse to the battle. */
  go(): void;
}
declare global {
  interface Window {
    battleAhead?: BattleAhead;
  }
}

/** The battle could not be built here: the website is on its own again. Nothing happens on a page that is no such frame. */
export function giveUpAhead() {
  if (!ahead.waiting) return;
  delete window.battleAhead;
  window.frameElement?.remove();
}

/** What the frame hears when building the battle in it showed a computer too slow for its map (src/slow-build.ts). */
export const tooSlowEvent = "battle-too-slow";
export const tooSlowAhead = () => void window.frameElement?.dispatchEvent(new Event(tooSlowEvent));

/**
 * Whether what went wrong is the game's. Our host adds a script that counts visits, which ad blockers stop, and
 * extensions run their own code in every page: the battle does without either.
 */
export function ofTheGame({ target, filename, message }: { target?: unknown; filename?: string; message?: string }, origin: string) {
  const { src, href } = (target ?? {}) as { src?: unknown; href?: unknown },
    from = [src, href, filename].find((at): at is string => typeof at === "string" && at !== "");
  // A browser hides where another site's error came from, and says only this.
  return from ? from.replace(/^blob:/, "").startsWith(`${origin}/`) : message !== "Script error.";
}

const troubled = (event: Event) => {
  if (ofTheGame(event, location.origin)) giveUpAhead();
};

/** In the frame: works in the background until the website calls `go`, then does this. */
export function waitForPlay(pressed: () => void) {
  behind.on = true;
  for (const trouble of ["error", "unhandledrejection", "webglcontextlost"]) addEventListener(trouble, troubled, true);
  ahead.played = new Promise((done) => {
    window.battleAhead = {
      go() {
        ahead.waiting = behind.on = false;
        for (const trouble of ["error", "unhandledrejection", "webglcontextlost"]) removeEventListener(trouble, troubled, true);
        pressed();
        // He may not have the mouse back from the website for the battle; it then asks for a click.
        void document
          .querySelector<HTMLCanvasElement>("#game")
          ?.requestPointerLock?.()
          ?.catch?.(() => {});
        document.querySelector<HTMLButtonElement>(".cover-go:not([hidden])")?.click();
        done();
      },
    };
  });
}
