import type * as pc from "playcanvas";
import { giveBack } from "../engine/render/give-back";
import { runSliced } from "../engine/sliced-work";
import { type FilledWith, SurfaceBaker } from "../surface-bake";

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
  private filled: FilledWith[];
  constructor(
    device: Pick<pc.GraphicsDevice, "on">,
    filled: readonly FilledWith[],
    private hire: () => SurfaceBaker = () => new SurfaceBaker(),
  ) {
    // The ground's own picture is painted from the battlefield, craters and all: only the page has that.
    this.filled = filled.filter(({ kind }) => kind !== "ground-atlas");
    device.on("devicerestored", () => void this.refill());
    device.on("destroy", () => clearTimeout(this.timer));
    this.letGo();
  }
  private get textures() {
    // One destroyed since has no device.
    return this.filled.map(({ texture }) => texture as unknown as Held).filter(({ device }) => device);
  }
  /** Lets go of the copies once the card has every one: two textures may share a picture. */
  private letGo() {
    clearTimeout(this.timer);
    const { textures } = this;
    if (textures.some((t) => t._needsUpload)) {
      this.timer = setTimeout(() => this.letGo(), again);
      return;
    }
    for (const { _levels: levels } of textures) {
      const [picture] = levels;
      levels[0] = null;
      if (picture && picture.byteLength === picture.buffer.byteLength) giveBack(picture);
    }
  }
  /** The card was away and holds nothing: everything is drawn again, a second or two without its picture. */
  private async refill() {
    clearTimeout(this.timer);
    const baker = this.hire();
    for (const { texture, kind, channel } of this.filled) if ((texture as unknown as Held).device) baker.fill(texture, kind, channel);
    await runSliced(baker.settle(), { budgetMs: 8 });
    baker.finish();
    this.letGo();
  }
}
