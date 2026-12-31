// What a battlefield's surfaces look like from afar: each texture's average, to
// stand in on a weak computer or a phone until the texture itself is drawn
// (`plain`, src/surface-bake.ts).
// The ground and the leaves are left out: a battle is not worth seeing without them.
import type { BakeKind, SurfaceSet } from "./surface-bake";

/** The normal of a flat face. */
const flat = "7f7ffe";
/** Colour, normal and gloss. A normal left out is flat; six digits are opaque. */
const averages: Partial<Record<string, string>> = {
  "cut-earth": "c1b29a|7f7ff618",
  ballast: "544f46",
  "model-atlas": "b9b9b9e8|7878efef|353535ef",
  "weapon-walnut": "5d3b22|8080f276",
  "weapon-steel": "3b3a3b|8080fcad",
  "weapon-edge": "6c6c68|8080fedd",
  "weapon-brass": "b48e4d|8080ff99",
  "vehicle-plate": "850610f7|8080fe",
  "ground-layers": "7e81a17f",
  earth: "b9aa92|7f7ffb1b|1b1b1b",
  chalk: "e7e3d6|7f7ffb1b|1b1b1b",
  "revetment-sandbag": "6a5c43|7f7ef9|171717",
  "revetment-corrugated": "7b6e68|8080f0|4c4c4c",
  "revetment-wicker": "5f482c|8080e8|212121",
  wood: "c3bcad||141414",
  plaster: "c7c4bf||0c0c0c",
  floorboards: "c2bbac||141414",
  bark: "8c8679||090909",
  stone: "a6a197||0e0e0e",
  brick: "a38e80||0b0b0b",
  slate: "8c949a||212121",
  tiles: "ae8d71||181818",
  fabric: "c1bdb2||050505",
  iron: "a79f96||484848",
  limewash: "d2cec0||090909",
  glass: "d1d7d7||e0e0e0",
  "fort-concrete": "ada9a3||0c0c0c",
  "prop-detail": "863420",
  "cloak-wool": "e0e0e073",
  "cloak-canvas": "dfdfdf73",
  "cape-wool": "|80808080",
  "cape-canvas": "|80808080",
  "own-sleeve": "c8c8c8e7|8080fe10",
  "own-skin": "e1dedcf8|8080fe42",
};

export function plainSurface(kind: BakeKind): SurfaceSet | undefined {
  const text = averages[kind.replace(/^((?:weapon|own|cape)-\w+)-\d+$/, "$1")];
  if (!text) return undefined;
  const [diffuse, normal, gloss] = [...text.split("|"), "", ""].map((v) =>
    Uint8Array.from([0, 2, 4, 6], (at) => parseInt((v || flat).padEnd(8, "f").slice(at, at + 2), 16)),
  );
  return { diffuse, normal, gloss };
}
