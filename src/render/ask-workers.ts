// What a battlefield's build asks of the background workers (src/surface-bake.ts) before it begins.
import { craterSoil } from "../crater-marks";
import { groundMaterial } from "../impact-surface";
import type { Quality } from "../graphics-quality";
import type { Renderer } from "../rendering";
import { battlefieldSurfaces, weaponBake, type SurfaceBaker } from "../surface-bake";
import { weaponSurfaces, weaponSurfaceSizes } from "../weapon-surfaces";
import { foliageMaterial, installModelAtlas, installVehiclePlate } from "./materials";
import { applyLookLight, askForSky, type SkyFaces } from "./sky-light";
import { askForHands } from "./view-arms";

/** Starts them on everything they can make, the longest and first needed ahead. Returns the sky, to be hung at the end. */
export function askWorkers(self: Renderer, baker: SurfaceBaker, quality: Quality): SkyFaces {
  const { map } = self;
  baker.survey(map, craterSoil(groundMaterial(map)));
  baker.want([
    ...(map.terrain ? (["ground-atlas", "cut-earth"] as const) : []),
    ...(map.terrain && self.look.ground ? (["ground-layers"] as const) : []),
    ...(map.sky || map.fort ? [] : (["foliage"] as const)),
    "model-atlas",
    "vehicle-plate",
    "prop-detail",
    ...(self.cloaksOn ? (["cloak-wool", "cloak-canvas"] as const) : []),
    ...battlefieldSurfaces(!!map.fort),
  ]);
  const sizes = (self.weaponBakeSizes = weaponSurfaceSizes(quality));
  baker.want(weaponSurfaces.map((kind) => weaponBake(kind, sizes[kind])));
  // Used by what is made after the workers are gone: soldiers, guns, the grass underfoot.
  if (!map.sky && !map.fort) foliageMaterial(self);
  installModelAtlas(self);
  installVehiclePlate(self);
  askForHands(baker);
  // It is lit from where the look puts the sun.
  applyLookLight(self);
  return askForSky(self, baker);
}
