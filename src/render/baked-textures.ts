import type { Work } from "../engine/sliced-work";
import type { Renderer } from "../rendering";
import { bakeSurface, type BakeKind, type SurfaceSet } from "../surface-bake";

export type BakedPixels = Partial<SurfaceSet>;

// The textures of one bake (src/surface-bake.ts). While a map is built behind
// the loading cover they are made empty at once, and a worker's pixels fill
// them before anything is drawn; otherwise the page bakes them here.
export function* bakedTextures(
  self: Renderer,
  kind: BakeKind,
  size: number | { width: number; height: number },
  names: Partial<Record<keyof SurfaceSet, string>>,
  bake: () => BakedPixels | Work<BakedPixels> = () => bakeSurface(kind),
  repeat = true,
): Work {
  const channels = (Object.keys(names) as (keyof SurfaceSet)[]).filter((channel) => !self.textures.has(names[channel]!));
  if (!channels.length) return;
  const { width, height } = typeof size === "number" ? { width: size, height: size } : size;
  if (self.surfaceBaker?.live) {
    for (const channel of channels)
      self.surfaceBaker.fill(
        self.texture(names[channel]!, width, height, () => undefined, repeat),
        kind,
        channel,
      );
    return;
  }
  const made = bake(),
    set = "next" in made ? yield* made : made;
  for (const channel of channels) {
    self.texture(names[channel]!, width, height, () => set[channel], repeat);
    yield "surfaces";
  }
}
