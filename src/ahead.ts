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

/** In the frame: works in the background until the website calls `go`, then does this. */
export function waitForPlay(pressed: () => void) {
  behind.on = true;
  for (const trouble of ["error", "unhandledrejection", "webglcontextlost"]) addEventListener(trouble, giveUpAhead, true);
  ahead.played = new Promise((done) => {
    window.battleAhead = {
      go() {
        ahead.waiting = behind.on = false;
        for (const trouble of ["error", "unhandledrejection", "webglcontextlost"]) removeEventListener(trouble, giveUpAhead, true);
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
