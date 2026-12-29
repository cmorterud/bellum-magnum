// How far the loading bar has come once the battlefield stands, counted from
// what is still left rather than guessed from the clock: on a slow computer
// this is most of the wait. The shares follow where real visitors' time went
// (health page, December 2026).

export interface StillLeft {
  /** What the workers have still to make: textures, hands, the sky. */
  surfaces: number;
  /** Programs the driver is still at. */
  shaders: number;
  /** The soldiers are in, and the last shaders are waited for. */
  warmedUp: boolean;
}
const shares = { surfaces: 0.46, soldiers: 0.66, graphics: 0.75, last: 0.95 };

export class WarmShare {
  private most = { surfaces: 0, shaders: 0 };
  now(left: StillLeft): [done: number, stage: string, detail: string] {
    if (!left.warmedUp) {
      if (!left.surfaces) return [shares.soldiers, "Adding the soldiers", ""];
      return this.counted("surfaces", left.surfaces, shares.surfaces, shares.soldiers, "Painting wood, stone and cloth");
    }
    if (!left.shaders) return [shares.last, "Last touches", ""];
    return this.counted("shaders", left.shaders, shares.graphics, shares.last, "Preparing the graphics");
  }
  private counted(what: "surfaces" | "shaders", left: number, from: number, to: number, stage: string): [number, string, string] {
    const most = (this.most[what] = Math.max(this.most[what], left)),
      done = most - left;
    return [from + ((to - from) * done) / most, stage, `${done} of ${most}`];
  }
}
