// What a battlefield's build asks of the background workers (src/surface-bake.ts) before it begins.
import type { Quality } from "../graphics-quality";
import type { Renderer } from "../rendering";
import { battlefieldSurfaces, weaponBake, type SurfaceBaker } from "../surface-bake";
import { weaponSurfaces, weaponSurfaceSizes } from "../weapon-surfaces";
import { foliageMaterial, installModelAtlas, installVehiclePlate, settleBakedSurfaces } from "./materials";
import { applyLookLight, askForSky, hangSkySteps, type SkyFaces } from "./sky-light";
import { askForPieces } from "./relight";
import { askForHands, installOwnPictures, lateHands } from "./view-arms";
import { askForWoods } from "./far-woods";
import { basicComputer } from "../basic-computer";
import { phoneVisit } from "../phone-visit";
import { PictureCopies } from "./picture-copies";
import { plainSurface } from "../plain-surfaces";
import { allDrawn } from "../engine/render/quiet-moment";
import { runSliced, type Work } from "../engine/sliced-work";
import { installCloakCloth } from "./cloaks";
import { cloakArmyFor, cloakLooks } from "../cloak-look";
import { factionFor } from "../loadouts";

type Asked = { sky: SkyFaces; hands: Promise<void> };

/** Starts them on everything they can make, the longest and first needed ahead. Returns what is hung at the end. */
export function askWorkers(self: Renderer, baker: SurfaceBaker, quality: Quality): Asked {
  const { map } = self;
  baker.survey(map);
  let sparing = false;
  if (self.afterwards) {
    baker.driverBusy = () => !!self.quiet?.waiting;
    baker.cardFree = () => allDrawn(self.app.graphicsDevice);
    // A Chromebook's visitor left after 41 s of loading (2026-12-29), most of it one worker drawing these.
    // A phone is as slow: 26 s on two of the first (2026-12-29), 18 of them for these.
    // A good computer waits 3 s for them when Play is pressed at once, and has them all soon after it is over the top.
    sparing = basicComputer.on || phoneVisit.on;
    baker.brisk = !sparing;
    baker.plain = plainSurface;
  }
  // The page comes to the buildings first, and stood idle for them (2.4 s on Spring Offensive).
  if (map.destruction) askForPieces(self, baker);
  // Soon wanted, and quickly made.
  askForWoods(self, baker, quality);
  // The soldiers and the shaders wait for the sky and his hands, and only the cover for the textures.
  // The sky is lit from where the look puts the sun.
  applyLookLight(self);
  // The cloth of the cloaks, for the armies on this field.
  const cloths = self.cloaksOn
    ? [...new Set((["blue", "red"] as const).map((team) => cloakLooks[cloakArmyFor(factionFor(map, team))].cloth))]
    : [];
  const asked = { sky: askForSky(self, baker), hands: askForHands(baker, sparing) };
  baker.want([
    ...(map.terrain ? (["ground-atlas", "cut-earth"] as const) : []),
    ...(map.terrain && self.look.ground ? (["ground-layers"] as const) : []),
    ...(map.sky || map.fort ? [] : (["foliage"] as const)),
    "model-atlas",
    "vehicle-plate",
    "prop-detail",
    ...cloths.map((cloth) => `cloak-${cloth}` as const),
    ...battlefieldSurfaces(!!map.fort),
  ]);
  const sizes = (self.weaponBakeSizes = weaponSurfaceSizes(quality));
  baker.want(weaponSurfaces.map((kind) => weaponBake(kind, sizes[kind])));
  // Used by what is made after the workers are gone: soldiers, guns, the grass underfoot.
  if (!map.sky && !map.fort) foliageMaterial(self);
  installModelAtlas(self);
  installVehiclePlate(self);
  installOwnPictures(self);
  for (const cloth of cloths) installCloakCloth(self, cloth);
  return asked;
}

/** Hangs the sky and waits for the last of the textures; then the workers go. */
export function* hangPictures(self: Renderer, asked?: Asked): Work {
  // Behind the cover the soldiers are made meanwhile (src/render/warm-up.ts).
  if (self.afterwards) {
    self.lit = runSliced(hangSky(self, asked), { budgetMs: 16 });
    self.pictures = self.lit.then(() => runSliced(settle(self), { budgetMs: 16 }));
    // Whoever waits for them hears of a failure.
    for (const wait of [self.lit, self.pictures]) wait.catch(() => {});
    return;
  }
  yield* hangSky(self, asked);
  yield* settle(self);
}
function* hangSky(self: Renderer, asked?: Asked): Work {
  if (!asked) return;
  yield* hangSkySteps(self, asked.sky);
  yield asked.hands;
}
function* settle(self: Renderer): Work {
  yield* settleBakedSurfaces(self);
  const baker = self.surfaceBaker,
    hands = baker?.live ? lateHands(self, baker) : [];
  if (baker && (baker.blunt || hands.length) && self.afterwards) {
    self.afterwards.set(
      "textures",
      (function* () {
        void baker.sharpen(hands).then(() => dismiss(self, baker));
      })(),
    );
    return;
  }
  baker?.finish();
  dismiss(self, baker);
}
function dismiss(self: Renderer, baker?: SurfaceBaker) {
  self.surfaceBaker = undefined;
  if (baker) new PictureCopies(self.app.graphicsDevice, baker.filled);
}
