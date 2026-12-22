import type { MapDefinition } from "./map";

// The overview camera (src/rendering.ts, ?overview) looks straight down,
// orthographic, `depth / 2 + 5` m either side of the centre. An overhead
// render framed to the map's aspect shows exactly this rectangle.
export const overheadFrame = (map: Pick<MapDefinition, "width" | "depth">) => ({
  x0: -map.width / 2,
  z0: -(map.depth + 10) / 2,
  width: map.width,
  height: map.depth + 10,
});
