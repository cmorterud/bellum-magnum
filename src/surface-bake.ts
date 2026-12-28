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
import type { BackdropBox } from "./backdrop";
import { type FarCrowns, foliagePixels } from "./foliage";
import { groundLayerPixels } from "./ground-layers";
import { vehiclePlatePixels } from "./vehicle-surfaces";
import { propDetailPixels } from "./engine/render/prop-detail";
import { drawWeaponSurface, weaponSurfaces, weaponSurfaceSizes, type WeaponSurface } from "./weapon-surfaces";
import { earthPixels } from "./environment-surface";
import type { Crater } from "./destruction";
import type { MapDefinition } from "./map";
import type { Work } from "./engine/sliced-work";
import { layChurn, type ChurnGrid } from "./ground-surface";
import type { MapLook } from "./map-look";
import { revetmentMaps, type Finish } from "./revetment-surfaces";
import type { HandSide, PackedMesh, ViewHandPose } from "./view-hand";
import { type FieldSurvey, type PatchJob, patchJobs, surveyField } from "./field-survey";
import type { GroundPatch } from "./ground-work";
import type { BuiltPiece, PiecePlan } from "./built-pieces";
import type * as pc from "playcanvas";

export type BakedSurface = Exclude<SurfaceKind, "mud"> | ArchitecturalTexture;
/** A surface, or the soldiers' 2048x1024 material atlas (src/model-surfaces.ts, most of a second to bake). */
/** A weapon surface at a size (src/weapon-surfaces.ts): gloss rides in the normal map's alpha. */
export type WeaponBake = `weapon-${WeaponSurface}-${number}`;
export type BakeKind =
  | BakedSurface
  | "model-atlas"
  /** The map-sized soil of the battlefield the baker was given (src/ground-surface.ts), 1024 on a side. */
  | "ground-atlas"
  | "earth"
  | "chalk"
  | "cut-earth"
  | "ground-layers"
  | "foliage"
  | "vehicle-plate"
  | "prop-detail"
  | "cloak-wool"
  | "cloak-canvas"
  | `revetment-${Finish}`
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
const isRevetment = (kind: BakeKind): kind is `revetment-${Finish}` => kind.startsWith("revetment-");
const isWeaponBake = (kind: BakeKind): kind is WeaponBake => kind.startsWith("weapon-");
export function bakeSurface(kind: BakeKind): SurfaceSet {
  if (kind === "model-atlas") return modelSurfaceAtlas();
  if (kind === "ground-atlas") throw Error("The ground needs its battlefield (groundSurfacePixels)");
  if (kind === "earth" || kind === "chalk") return earthPixels(512, kind === "chalk");
  if (isRevetment(kind)) return revetmentMaps(kind.slice("revetment-".length) as Finish);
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

/** What the site has drawn while the visitor reads: all that most battlefields share, the longest first. */
export const everyPicture = (fine: boolean): BakeKind[] => {
  const sizes = weaponSurfaceSizes(fine ? "high" : "low");
  return [
    "cut-earth",
    "model-atlas",
    ...weaponSurfaces.map((kind) => weaponBake(kind, sizes[kind])),
    "vehicle-plate",
    "foliage",
    "ground-layers",
    ...battlefieldSurfaces(false),
    "prop-detail",
    "cloak-wool",
    "cloak-canvas",
  ];
};

/** What one of the workers is asked (src/surface-bake.worker.ts); it answers in the same order. */
export type BakeRequest =
  /** The battlefield, before the first job about its ground. */
  | FieldSurvey
  | { type: "bake"; kind: BakeKind }
  | { type: "sky"; look: MapLook; sun: [number, number, number]; scales: readonly { size: number; scale: number }[] }
  /** The player's own hands (src/view-hand.ts). */
  | { type: "hands"; poses: readonly (readonly [HandSide, ViewHandPose])[] }
  /** The woods beyond the battlefield, in leaf (src/foliage.ts). */
  | { type: "crowns"; boxes: readonly BackdropBox[] }
  /** Pieces of buildings, with the light of their rooms (src/built-pieces.ts). */
  | { type: "pieces"; pieces: readonly PiecePlan[]; keep: boolean }
  | PatchJob
  /** The last: write what was drawn into the browser's store (src/kept-pictures.ts), then stop. */
  | { type: "keep" }
  /** On the site, before any battle: draw this share of `everyPicture` for the store. */
  | { type: "ahead"; fine: boolean; share: number; of: number }
  /** After that: this share of a battlefield's ground, then stop. */
  | { type: "field-ahead"; field: FieldSurvey; patches: readonly PatchJob[]; share: number; of: number };
export type GroundSet = SurfaceSet & {
  /** With the ground's own soil: what it was painted from. */
  churn?: ChurnGrid;
};
export type BakeAnswer =
  | GroundSet
  | GroundPatch[]
  /** The six faces of each sky asked for. */
  | Uint8Array[][]
  | PackedMesh[]
  | FarCrowns
  | BuiltPiece[];
/** A texture waiting for its pixels. */
type Filled = Pick<pc.Texture, "upload">;
type BakePort = Pick<Worker, "onmessage" | "onerror" | "terminate"> & { postMessage(message: BakeRequest): void };
interface Job {
  message: BakeRequest;
  done: (answer: BakeAnswer) => void;
}
interface Hand {
  port: BakePort;
  /** Has its copy of the ground. */
  ground: boolean;
  job?: Job;
}
/** One thread stays with the page; more than four would only wait on memory. */
export const bakeHands = (threads = globalThis.navigator?.hardwareConcurrency ?? 4) => Math.max(1, Math.min(4, threads - 1));
/** Pieces of buildings made in one job. */
const piecesAJob = 40;

const givePixels = (texture: Filled, pixels: Uint8Array) => {
  (texture as unknown as { _levels: unknown[] })._levels[0] = pixels;
  return texture;
};
/** The texture in one colour. */
function allOver(texture: Filled, [r, g, b, a]: Uint8Array) {
  const { width, height } = texture as unknown as pc.Texture;
  const pixels = new Uint32Array(width * height).fill(((a << 24) | (b << 16) | (g << 8) | r) >>> 0);
  return new Uint8Array(pixels.buffer);
}
/** Lays a texture's pixels in it. They become the texture's own copy. */
export function layPixels(texture: Filled, pixels: Uint8Array) {
  givePixels(texture, pixels);
  texture.upload();
}
/** Milliseconds pictures wait at most for the graphics driver, once the last has come. */
const longestHold = 3000;

/**
 * The page's side of the workers that bake a battlefield's surfaces and shape
 * its ground while the page builds the rest. A texture is made at once and
 * filled when its pixels come (`fill`); the build waits for the last of them
 * at its very end (`settle`), before anything is drawn.
 */
export class SurfaceBaker {
  private hands: Hand[] = [];
  private queue: Job[] = [];
  private surveyed?: MapDefinition;
  /** Nothing has been shelled yet. */
  private untouched = false;
  private unanswered = new Set<() => void>();
  private baked = new Map<BakeKind, SurfaceSet>();
  private asked = new Set<BakeKind>();
  private owed = new Map<BakeKind, { texture: Filled; channel: keyof SurfaceSet }[]>();
  private patches = new Map<string, GroundPatch>();
  private keys: readonly string[] = [];
  private pieces = new Map<string, BuiltPiece["sheets"]>();
  private building = new Set<string>();
  private waiters: (() => void)[] = [];
  private held: Filled[] = [];
  /** Left for `sharpen`: what a battle can begin without, in its plain colour until then. */
  private later: BakeKind[] = [];
  private postponed = new Set<BakeKind>();
  /** The colour each stands in as, one for each channel. Undefined: it is worth the wait. */
  plain?: (kind: BakeKind) => SurfaceSet | undefined;
  /** The graphics driver is at the shaders: a picture sent now holds the page up until it is done with them. */
  driverBusy = () => false;
  private field?: FieldSurvey;
  constructor(
    start: (() => BakePort) | undefined = typeof Worker === "undefined"
      ? undefined
      : () => new Worker(new URL("./surface-bake.worker.ts", import.meta.url), { type: "module" }),
    count = bakeHands(),
  ) {
    if (!start) return;
    try {
      for (let i = 0; i < count; i++) this.hands.push(this.hire(start()));
    } catch {
      this.lose();
    }
  }
  /** Workers are at it: what is asked for comes by itself. */
  get live() {
    return this.hands.length > 0;
  }
  private hire(port: BakePort) {
    const hand: Hand = { port, ground: false };
    port.onmessage = (e: MessageEvent<BakeAnswer>) => {
      const job = hand.job;
      hand.job = undefined;
      job?.done(e.data);
      this.next(hand);
      this.wake();
    };
    // One that fails takes the rest with it: the page bakes what is missing (settle).
    port.onerror = () => this.lose();
    return hand;
  }
  private next(hand: Hand) {
    const job = this.queue.shift();
    if (!job) return;
    hand.job = job;
    const { message } = job;
    if (!hand.ground && this.field && (message.type === "patches" || (message.type === "bake" && message.kind === "ground-atlas"))) {
      hand.ground = true;
      hand.port.postMessage(this.field);
    }
    hand.port.postMessage(message);
  }
  private ask(...jobs: Job[]) {
    this.queue.push(...jobs);
    this.start();
  }
  private start() {
    for (const hand of this.hands) if (!hand.job) this.next(hand);
  }
  /** Starts baking these, in order; without a worker this does nothing and the page bakes on demand. */
  want(kinds: readonly BakeKind[]) {
    if (!this.live) return;
    for (const kind of kinds) {
      if (this.asked.has(kind)) continue;
      this.asked.add(kind);
      if (this.plain?.(kind)) {
        this.later.push(kind);
        this.postponed.add(kind);
      } else this.bake(kind);
    }
  }
  private bake(kind: BakeKind) {
    this.ask({
      message: { type: "bake", kind },
      done: (set) => {
        this.baked.set(kind, set as SurfaceSet);
        for (const { texture, channel } of this.owed.get(kind) ?? []) {
          const pixels = (set as SurfaceSet)[channel];
          // The battle is on: one a step.
          if (this.postponed.has(kind)) this.held.push(givePixels(texture, pixels));
          else this.lay(texture, pixels);
        }
        this.owed.delete(kind);
        const { churn } = set as { churn?: ChurnGrid };
        if (churn && this.surveyed) layChurn(this.surveyed, churn);
      },
    });
  }
  /** Draws what stands in plain, once the battle is up. Undefined when nothing does. */
  sharpen(): Work | undefined {
    if (!this.live || !this.later.length) return undefined;
    return this.drawLater();
  }
  private *drawLater(): Work {
    for (const kind of this.later.splice(0)) this.bake(kind);
    while (this.live && (this.held.length || [...this.owed.keys()].some((kind) => this.postponed.has(kind)))) {
      this.held.shift()?.upload();
      yield "textures";
    }
    this.finish();
  }
  /** The battlefield whose ground is to be shaped and painted; false when it can't be handed over. */
  survey(map: MapDefinition) {
    if (!this.live) return false;
    this.surveyed = map;
    this.untouched = !map.destruction?.revision;
    this.field = surveyField(map);
    return true;
  }
  /** Has a worker make something else; undefined if none can. */
  make<T extends BakeAnswer>(message: Extract<BakeRequest, { type: "sky" | "hands" | "crowns" }>): Promise<T | undefined> {
    return new Promise((done) => {
      if (!this.live) return done(undefined);
      const lost = () => done(undefined);
      this.unanswered.add(lost);
      this.ask({
        message,
        done: (answer) => {
          this.unanswered.delete(lost);
          done(answer as T);
        },
      });
    });
  }
  /** Starts on these pieces of buildings, ahead of the textures: each is taken when the page comes to it (`built`). */
  build(plans: readonly PiecePlan[]) {
    if (!this.live) return;
    const jobs: Job[] = [];
    for (const { key } of plans) this.building.add(key);
    for (let i = 0; i < plans.length; i += piecesAJob)
      jobs.push({
        message: { type: "pieces", pieces: plans.slice(i, i + piecesAJob), keep: this.untouched },
        done: (pieces) => {
          for (const { key, sheets } of pieces as BuiltPiece[]) this.pieces.set(key, sheets);
        },
      });
    this.queue.unshift(...jobs);
    this.start();
  }
  /** Waits until the piece of this name has come, if one is on its way. */
  *awaitPiece(key: string): Work {
    if (this.live && this.building.has(key) && !this.pieces.has(key)) yield this.until(() => this.pieces.has(key));
  }
  /** The piece's meshes, handed over once; undefined if no worker made it. */
  built(key: string) {
    const sheets = this.pieces.get(key);
    this.pieces.delete(key);
    this.building.delete(key);
    return sheets;
  }
  /** Starts shaping these patches of ground, to be taken in this order (`shaped`). */
  shape(keys: readonly string[], craters: (key: string) => readonly Crater[] | undefined) {
    this.keys = keys;
    const jobs = patchJobs(keys, craters, this.untouched).map(
      (message): Job => ({
        message,
        done: (patches) => {
          for (const patch of patches as GroundPatch[]) this.patches.set(patch.key, patch);
        },
      }),
    );
    // Ahead of the textures, but not of the buildings: the build lays the ground last.
    const buildings = this.queue.filter(({ message }) => message.type === "pieces").length;
    this.queue.splice(buildings, 0, ...jobs);
    this.start();
  }
  /** The patches in the order asked for. One that a lost worker never sent comes as its key alone. */
  *shaped(take: (patch: GroundPatch | string) => void): Work {
    for (const key of this.keys) {
      if (this.live && !this.patches.has(key)) yield this.until(() => this.patches.has(key));
      take(this.patches.get(key) ?? key);
      this.patches.delete(key);
      yield "terrain";
    }
    this.keys = [];
  }
  /** Fills the texture with a channel of what is being baked, now or when it comes. */
  fill(texture: Filled, kind: BakeKind, channel: keyof SurfaceSet) {
    this.want([kind]);
    const set = this.baked.get(kind);
    if (set) return this.lay(texture, set[channel]);
    if (this.postponed.has(kind)) this.lay(texture, allOver(texture, this.plain!(kind)![channel]));
    this.owed.set(kind, [...(this.owed.get(kind) ?? []), { texture, channel }]);
  }
  /** The end of the build: waits for every pixel owed. The page bakes what lost workers never sent. */
  *settle(bake: (kind: BakeKind) => SurfaceSet = bakeSurface): Work {
    if (this.live) yield this.until(() => [...this.owed.keys()].every((kind) => this.postponed.has(kind)) && !this.unanswered.size);
    for (const [kind, textures] of this.owed) {
      if (this.live && this.postponed.has(kind)) continue;
      const set = bake(kind);
      for (const { texture, channel } of textures) layPixels(texture, set[channel]);
      this.owed.delete(kind);
      yield "surfaces";
    }
    const until = performance.now() + longestHold;
    while (this.held.length && this.driverBusy() && performance.now() < until) yield new Promise((done) => setTimeout(done, 10));
    for (const texture of this.held.splice(0)) {
      texture.upload();
      yield "surfaces";
    }
  }
  private lay(texture: Filled, pixels: Uint8Array) {
    if (!this.driverBusy()) return layPixels(texture, pixels);
    givePixels(texture, pixels);
    this.held.push(texture);
  }
  private until(met: () => boolean): Promise<void> {
    return new Promise((done) => {
      const check = () => (met() || !this.live ? done() : void this.waiters.push(check));
      check();
    });
  }
  private wake() {
    for (const check of this.waiters.splice(0)) check();
  }
  private lose() {
    this.dispose();
  }
  /** The battlefield is built: they put what they drew away for the next one, and stop by themselves. */
  finish() {
    for (const hand of this.hands.splice(0)) hand.port.postMessage({ type: "keep" });
    this.dispose();
  }
  dispose() {
    for (const { port } of this.hands) port.terminate();
    this.hands = [];
    this.queue = [];
    for (const lost of this.unanswered) lost();
    this.unanswered.clear();
    this.wake();
  }
}
