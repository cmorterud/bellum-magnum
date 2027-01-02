import type * as pc from "playcanvas";
import { giveBack } from "../engine/render/give-back";
import { runSliced } from "../engine/sliced-work";
import { SurfaceBaker } from "../surface-bake";

// The engine keeps every texture's picture on the page once the graphics card
// has it, for the day the browser takes the card away. They came to 110 MB on
// Spring Offensive, and Firefox ran out of memory there on computers with
// little to spare (December 2026). The workers that drew them can draw them
// again, so the page lets its copies go, and asks for them anew if that day comes.

type Held = Omit<pc.Texture, "_levels" | "_needsUpload" | "device"> & {
  _levels: (ArrayBufferView | null)[];
  _needsUpload: boolean;
  device: pc.GraphicsDevice | null;
};

/** Milliseconds between two looks at whether the card has them all. */
const again = 3000;

export class PictureCopies {
  private timer?: ReturnType<typeof setTimeout>;
  constructor(
    device: Pick<pc.GraphicsDevice, "on">,
    /** Who had them drawn. Some may still be on their way. */
    private baker: Pick<SurfaceBaker, "filled" | "live" | "lean" | "forget">,
    private hire: () => SurfaceBaker = () => new SurfaceBaker(),
  ) {
    device.on("devicerestored", () => void this.refill());
    device.on("destroy", () => clearTimeout(this.timer));
    this.letGo();
  }
  private get held() {
    // The ground's own picture is painted from the battlefield, craters and all: only the page has that.
    // One destroyed since has no device.
    return this.baker.filled.filter(({ texture, kind }) => kind !== "ground-atlas" && (texture as unknown as Held).device);
  }
  /**
   * Lets go of each copy once the card has it. Not all at once when the last has
   * gone: what nobody has looked at yet waits half a minute, and a phone held
   * 100 MB of the others until then. Two textures may share a picture.
   */
  private letGo() {
    clearTimeout(this.timer);
    const { held } = this,
      waiting = held.map(({ texture }) => texture as unknown as Held).filter((t) => t._needsUpload);
    if (waiting.length || this.baker.live) this.timer = setTimeout(() => this.letGo(), again);
    const wanted = new Set(waiting.map(({ _levels }) => _levels[0]));
    for (const { texture, kind } of held) {
      const { _levels: levels } = texture as unknown as Held,
        [picture] = levels;
      if (!picture || wanted.has(picture)) continue;
      levels[0] = null;
      this.baker.forget(kind);
      if (picture.byteLength === picture.buffer.byteLength) giveBack(picture);
    }
  }
  /** The card was away and holds nothing: everything is drawn again, a second or two without its picture. */
  private async refill() {
    clearTimeout(this.timer);
    const baker = this.hire();
    baker.lean = this.baker.lean;
    for (const { texture, kind, channel } of this.held) baker.fill(texture, kind, channel);
    await runSliced(baker.settle(), { budgetMs: 8 });
    baker.finish();
    this.letGo();
  }
}
