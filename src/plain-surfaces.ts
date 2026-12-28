// What a battlefield's surfaces look like from afar: each texture's average, to
// stand in until the texture itself is drawn (?plaintextures, src/surface-bake.ts).
// The ground and the leaves are left out: a battle is not worth seeing without them.
import type { BakeKind, SurfaceSet } from "./surface-bake";

/** Colour, normal and gloss, as eight digits each. */
const averages: Partial<Record<string, string>> = {
  "cut-earth": "c1b29aff|7f7ff618",
  "model-atlas": "b9b9b9e8|7878efef|353535ef",
  "weapon-walnut": "5d3b22ff|8080f276",
  "weapon-steel": "3b3a3bff|8080fcad",
  "weapon-edge": "6c6c68ff|8080fedd",
  "weapon-brass": "b48e4dff|8080ff99",
  "vehicle-plate": "850610f7|8080feff",
  "ground-layers": "7e81a17f",
  wood: "c3bcadff|7f7ffeff|141414ff",
  plaster: "c7c4bfff|7f7ffeff|0c0c0cff",
  floorboards: "c2bbacff|7f7ffeff|141414ff",
  bark: "8c8679ff|7f7ff4ff|090909ff",
  stone: "a6a197ff|7f7ffdff|0e0e0eff",
  brick: "a38e80ff|7f7ff9ff|0b0b0bff",
  slate: "8c949aff|7f7ffcff|212121ff",
  tiles: "ae8d71ff|7f7ffcff|181818ff",
  fabric: "c1bdb2ff|7f7ffeff|050505ff",
  iron: "a79f96ff|7f7ffdff|484848ff",
  limewash: "d2cec0ff|7f7ffeff|090909ff",
  glass: "d1d7d7ff|7f7ffeff|e0e0e0ff",
  "fort-concrete": "ada9a3ff|7f7ffeff|0c0c0cff",
  "prop-detail": "863420ff",
  "cloak-wool": "e0e0e073|8080ffff",
  "cloak-canvas": "dfdfdf73|8080ffff",
};
const none = new Uint8Array(0);

export function plainSurface(kind: BakeKind): SurfaceSet | undefined {
  const text = averages[kind.replace(/^(weapon-\w+)-\d+$/, "$1")];
  if (!text) return undefined;
  const [diffuse, normal = none, gloss = none] = text
    .split("|")
    .map((v) => Uint8Array.from({ length: v.length / 2 }, (_, i) => parseInt(v.slice(i * 2, i * 2 + 2), 16)));
  return { diffuse, normal, gloss };
}
