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
