// What a plain wall, pier or slab is built of, by place: the box says only
// "masonry" or "concrete". Drawn by src/masonry-geometry.ts.
import type { Box, MapDefinition } from "./map";
import { dressed } from "./map-traits";
import { gallipoliDressed } from "./gallipoli-dressing";
import { pillboxConcrete, ypresDressed } from "./ypres-dressing";
import { chalkCountry } from "./ground-surface";
import type { WallStyle } from "./masonry-geometry";

// Dressed stone wherever the piece is part of a church, a shrine, a quay or a
// bridge; the rest is the brick of the district.
const dressedStone = /church|chapel|calvary|shrine|well|quay|parapet|lock|fountain|monument|work-|poudriere|font/;

export function wallLook(map: MapDefinition, b: Box, stage: number): WallStyle {
  const knocked = stage > 0,
    id = b.id ?? "";
  if (b.kind === "concrete")
    return {
      surface: "fort-concrete",
      tint: ypresDressed(map) && b.landmark ? pillboxConcrete(stage, b.founded) : knocked ? "#9b9789" : "#aeaa9c",
      flat: true,
      poured: true,
      // The pillboxes were hidden under sods, and some of them still lie there.
      turf: ypresDressed(map) && b.landmark && b.supports ? "#565236" : undefined,
      raised: b.founded && !!b.supports,
    };
  if (gallipoliDressed(map)) return { surface: "stone", tint: knocked ? "#a59a84" : "#c9bda2" };
  const stone = dressedStone.test(id);
  if (dressed(map, "village-outdoors")) {
    if (/quay/.test(id)) return { surface: "stone", tint: "#a9a496", coping: "#c2bdae" };
    return stone
      ? { surface: "stone", tint: "#b5ad9a", coping: knocked ? undefined : "#cbc4b2" }
      : { surface: "brick", tint: knocked ? "#8d6a5c" : "#a5796a", coping: knocked ? undefined : "#c4bdab" };
  }
  if (chalkCountry(map))
    return stone
      ? { surface: "stone", tint: knocked ? "#c2bba7" : "#ddd6c4" }
      : { surface: "brick", tint: knocked ? "#8a7067" : "#a88779" };
  // Flanders builds in brick; by 1917 it is sodden and sooty.
  if (ypresDressed(map) && !stone) return { surface: "brick", tint: knocked ? "#806157" : "#93705f" };
  // Lorraine limestone (Verdun) and anywhere else: rubble stone, brick stacks.
  if (/chimney|stack/.test(id)) return { surface: "brick", tint: knocked ? "#86695d" : "#9d7767" };
  return { surface: "stone", tint: knocked ? "#a89d88" : "#c0b59d" };
}
