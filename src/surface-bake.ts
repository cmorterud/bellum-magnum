// Surface textures (plaster, timber, brick, the fort's stone...) are pure
// functions of their kind, but each takes 100-300 ms to work out. Baked on the
// page they froze it while a battlefield was built behind the briefing, so a
// worker bakes them in parallel instead, and the build picks them up.
// Without a worker (tests, tools, old browsers) the renderer bakes on the page
// as before: either way the pixels are the same.
import { architecturalTextures, architecturePixels, architectureSize, type ArchitecturalTexture } from "./architecture-surfaces";
import { surfacePixels, type SurfaceKind } from "./battlefield-look";
import { cloakClothPixels } from "./cloak-cloth";
import { modelSurfaceAtlas } from "./model-surfaces";
import { cutEarthPixels } from "./cut-earth";
import { foliagePixels } from "./foliage";
import { groundLayerPixels } from "./ground-layers";
import { vehiclePlatePixels } from "./vehicle-surfaces";
import { propDetailPixels } from "./engine/render/prop-detail";
import { drawWeaponSurface, type WeaponSurface } from "./weapon-surfaces";

export type BakedSurface = Exclude<SurfaceKind, "mud"> | ArchitecturalTexture;
/** A surface, or the soldiers' 2048x1024 material atlas (src/model-surfaces.ts, most of a second to bake). */
/** A weapon surface at a size (src/weapon-surfaces.ts): gloss rides in the normal map's alpha. */
export type WeaponBake = `weapon-${WeaponSurface}-${number}`;
export type BakeKind =
  | BakedSurface
  | "model-atlas"
  | "cut-earth"
  | "ground-layers"
  | "foliage"
  | "vehicle-plate"
  | "prop-detail"
  | "cloak-wool"
  | "cloak-canvas"
  | WeaponBake;
export const weaponBake = (kind: WeaponSurface, size: number): WeaponBake => `weapon-${kind}-${size}`;
export interface SurfaceSet {
  diffuse: Uint8Array;
  normal: Uint8Array;
  gloss: Uint8Array;
}

const architectural = (kind: BakedSurface): kind is ArchitecturalTexture => (architecturalTextures as string[]).includes(kind);
/** Pixels on a side: shared 1.6 m architectural tiles are small. */
export const surfaceSize = (kind: BakedSurface) => (architectural(kind) ? architectureSize : 512);
const isWeaponBake = (kind: BakeKind): kind is WeaponBake => kind.startsWith("weapon-");
export function bakeSurface(kind: BakeKind): SurfaceSet {
  if (kind === "model-atlas") return modelSurfaceAtlas();
  if (isWeaponBake(kind)) {
    const [, surface, size] = kind.split("-");
    const { diffuse, normal } = drawWeaponSurface(surface as WeaponSurface, Number(size));
    return { diffuse, normal, gloss: new Uint8Array(0) };
  }
  if (kind === "cloak-wool" || kind === "cloak-canvas")
    return { ...cloakClothPixels(kind === "cloak-wool" ? "wool" : "canvas"), gloss: new Uint8Array(0) };
  if (kind === "prop-detail") {
    const empty = new Uint8Array(0);
    return { diffuse: propDetailPixels(), normal: empty, gloss: new Uint8Array(0) };
  }
  if (kind === "vehicle-plate") {
    const { detail, normal } = vehiclePlatePixels();
    return { diffuse: detail, normal, gloss: new Uint8Array(0) };
  }
  if (kind === "ground-layers") return { diffuse: groundLayerPixels(), normal: new Uint8Array(0), gloss: new Uint8Array(0) };
  if (kind === "foliage") return { diffuse: foliagePixels(), normal: new Uint8Array(0), gloss: new Uint8Array(0) };
  if (kind === "cut-earth") {
    const { diffuse, normal } = cutEarthPixels();
    return { diffuse, normal, gloss: new Uint8Array(0) };
  }
  return architectural(kind) ? architecturePixels(kind, surfaceSize(kind)) : surfacePixels(kind, surfaceSize(kind));
}
/** Every surface a battlefield's buildings, cover and trees can use; the fort's only on Fort Vaux. */
export const battlefieldSurfaces = (fort: boolean): BakedSurface[] => [
  "wood",
  "plaster",
  "floorboards",
  "bark",
  ...architecturalTextures.filter((kind) => fort || kind !== "fort-stone"),
];

export class SurfaceBaker {
  private worker?: Worker;
  private baked = new Map<BakeKind, SurfaceSet>();
  private asked = new Set<BakeKind>();
  private done = new Set<BakeKind>();
  private waiters: (() => void)[] = [];
  constructor(useWorker = typeof Worker !== "undefined") {
    if (!useWorker) return;
    try {
      this.worker = new Worker(new URL("./surface-bake.worker.ts", import.meta.url), { type: "module" });
      this.worker.onmessage = (e: MessageEvent<{ kind: BakeKind; set: SurfaceSet }>) => {
        this.baked.set(e.data.kind, e.data.set);
        this.done.add(e.data.kind);
        this.wake();
      };
      this.worker.onerror = () => this.drop();
    } catch {
      this.worker = undefined;
    }
  }
  /** Starts baking these, in order; without a worker this does nothing and the page bakes on demand. */
  want(kinds: readonly BakeKind[]) {
    if (!this.worker) return;
    for (const kind of kinds) {
      if (this.asked.has(kind)) continue;
      this.asked.add(kind);
      this.worker.postMessage(kind);
    }
  }
  /** The baked pixels, handed over once (the renderer keeps the texture). */
  take(kind: BakeKind): SurfaceSet | undefined {
    const set = this.baked.get(kind);
    this.baked.delete(kind);
    return set;
  }
  /** Resolves once every asked one of these is baked, or the worker has gone; undefined when nothing is outstanding. */
  ready(kinds: readonly BakeKind[]): Promise<void> | undefined {
    const outstanding = () => !!this.worker && kinds.some((kind) => this.asked.has(kind) && !this.done.has(kind));
    if (!outstanding()) return undefined;
    return new Promise((done) => {
      const check = () => (outstanding() ? this.waiters.push(check) : done());
      check();
    });
  }
  private wake() {
    const waiting = this.waiters;
    this.waiters = [];
    for (const check of waiting) check();
  }
  private drop() {
    this.worker?.terminate();
    this.worker = undefined;
    this.wake();
  }
  dispose() {
    this.worker?.terminate();
    this.worker = undefined;
    this.wake();
  }
}
