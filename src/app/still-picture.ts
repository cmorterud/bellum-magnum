// The battle behind the pause page of a solo battle stands still, so its last
// picture stays on screen and is not drawn again. Drawing it each frame made
// the menu as slow as the battle: at 3 frames a second a click on a tab took
// 0.7 s to show (2027-01-01).

/** Pictures drawn after the battle stops, so the last one is without the gun's kick and the like. */
const lastPictures = 2;
/** After a change to the picture itself it is drawn this long, since shadows and shaders may follow a few frames later. */
export const settleMs = 1000;

export class StillPicture {
  private drawn = 0;
  private shown = "";
  private until = 0;

  /**
   * Whether this frame can leave the picture as it is. `stopped`: nothing in
   * the battle moves and the pause page is open. `looks`: everything that
   * changes the picture from the menu, or clears it, such as the window's size.
   */
  holds(now: number, stopped: boolean, looks: () => string): boolean {
    if (!stopped) {
      this.drawn = this.until = 0;
      this.shown = "";
      return false;
    }
    const shown = looks();
    if (this.drawn && shown !== this.shown) this.until = now + settleMs;
    this.shown = shown;
    if (this.drawn >= lastPictures && now >= this.until) return true;
    this.drawn++;
    return false;
  }
}

/** A battle online goes on behind its menu, so its picture can't stand still: this often is enough to see that it does. */
export const menuPictureMs = 66;

/**
 * Behind an online menu the battle is drawn only now and then. Drawn every frame, and blurred under the menu each
 * time, it left a laptop's graphics chip no time for the menu: five of eleven presses waited over 0.2 s, one of them
 * 1.8 s (2027-01-02). The battle itself misses nothing: only the picture is left out.
 */
export class MenuPicture {
  private drawnAt?: number;
  private due = 0;
  skips(now: number, menu: boolean): boolean {
    if (!menu) {
      this.drawnAt = undefined;
      this.due = 0;
      return false;
    }
    if (this.drawnAt !== undefined) {
      // A slow picture leaves the menu twice its own time.
      this.due = this.drawnAt + Math.max(menuPictureMs, 3 * (now - this.drawnAt));
      this.drawnAt = undefined;
    }
    if (now < this.due) return true;
    this.drawnAt = now;
    return false;
  }
}

/** The frame as ever, but for the drawing of it: what was on screen stays. */
export function withoutPicture(app: { autoRender: boolean }, frame: () => void) {
  const draws = app.autoRender;
  app.autoRender = false;
  try {
    frame();
  } finally {
    app.autoRender = draws;
  }
}
