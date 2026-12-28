// A soldier's leg from hip to boot top: long trousers wound in puttees, or an
// ANZAC's cut-down shorts over a bare leg (anzacDress in src/soldier-kit.ts).
import type * as pc from "playcanvas";
import type { CharacterShape } from "../character-geometry";
import type { ModelSurface } from "../model-surfaces";
import type { bodyFit } from "../soldier-kit";

type Part = (
  name: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  c: string,
  parent: pc.Entity,
  shape?: CharacterShape,
  coarse?: boolean,
  surface?: ModelSurface,
) => pc.Entity;
type Fit = ReturnType<typeof bodyFit>;

/** Grey wool, rolled down over the boot top. */
export const sockTint = "#8d8874";

// Other code finds a limb by its name, bare or not: only its shape and surface differ.
export function bareLeg(part: Part, fit: Fit, hip: pc.Entity, knee: pc.Entity, trousers: string, skin: string) {
  // Wide in the leg and well clear of the knee, over a bare calf. Puttees up to
  // the knee left a band of skin that looked like a hole in long trousers.
  part("thigh", 0, -0.135, 0, fit.thigh[0] * 1.06, 0.29, fit.thigh[1] * 1.06, trousers, hip, "shortLeg");
  part("bare knee", 0, -0.32, 0, fit.knee[0] * 0.95, 0.24, fit.knee[2] * 0.98, skin, hip, "limb");
  // Inside the leg while it is straight, and rounding the bend when he kneels:
  // skin parts that only just touch meet in a jagged line.
  part("knee joint", 0, 0, 0, fit.knee[0] * 0.72, fit.knee[1] * 0.74, fit.knee[2] * 0.74, skin, knee, "soft", true, "skin");
  part("shin", 0, -0.2, 0, fit.shin[0], 0.42, fit.shin[1] * 1.05, skin, knee, "calf", false, "skin");
  part("rolled sock", 0, -0.315, 0, 0.128, 0.1, 0.138, sockTint, knee, "limb");
}

/** `puttee` is the national armies' tint, wound from the trouser cloth's own dye; without it, the training figures'. */
export function trouserLeg(part: Part, fit: Fit, hip: pc.Entity, knee: pc.Entity, trousers: string, puttee?: string) {
  part("thigh", 0, -0.21, 0, fit.thigh[0], 0.46, fit.thigh[1], trousers, hip, "limb");
  part("knee joint", 0, 0, 0, ...fit.knee, trousers, knee, "soft", !!puttee);
  part("shin", 0, -0.185, 0, fit.shin[0], 0.4, fit.shin[1], trousers, knee, "limb");
  part("puttee", 0, puttee ? -0.235 : -0.23, 0, ...fit.puttee, puttee ?? "#77715a", knee, "limb");
}
