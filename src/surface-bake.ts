// Surface textures (plaster, timber, brick, the fort's stone...) are pure
// functions of their kind, but each takes 100-300 ms to work out. Baked on the
// page they froze it while a battlefield was built behind the briefing, so a
// worker bakes them in parallel instead, and the build picks them up.
// Without a worker (tests, tools, old browsers) the renderer bakes on the page
// as before: either way the pixels are the same.
import { architecturalTextures, architecturePixels, architectureSize, type ArchitecturalTexture } from "./architecture-surfaces";
import { ballastPixels } from "./ballast-surface";
import { surfacePixels, type SurfaceKind } from "./battlefield-look";
import { cloakClothPixels } from "./cloak-cloth";
import { capeBake, type CapeBake, capePixels } from "./cloak-cape";
import type { CloakCloth } from "./cloak-look";
import { sleevePicture } from "./view-sleeve";
import { skinPixels } from "./view-skin";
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
import { type Work, behind } from "./engine/sliced-work";
import { layChurn, type ChurnGrid } from "./ground-surface";
import type { MapLook } from "./map-look";
import { revetmentMaps, type Finish } from "./revetment-surfaces";
import { sandbagPixels } from "./sandbag-cloth";
import type { HandSide, PackedMesh, ViewHandPose } from "./view-hand";
import { type FieldSurvey, type PatchJob, patchJobs, surveyField } from "./field-survey";
import type { GroundPatch } from "./ground-work";
import type { BuiltPiece, PiecePlan } from "./built-pieces";
import type * as pc from "playcanvas";

export type BakedSurface = Exclude<SurfaceKind, "mud"> | ArchitecturalTexture;
/** A surface, or the soldiers' 2048x1024 material atlas (src/model-surfaces.ts, most of a second to bake). */
/** A weapon surface at a size (src/weapon-surfaces.ts): gloss rides in the normal map's alpha. */
export type WeaponBake = `weapon-${WeaponSurface}-${number}`;
/** The player's own sleeve and skin at a size (src/view-cloth.ts, src/view-skin.ts), the shine in the normal map's alpha. */
export type OwnBake = `own-${"sleeve" | "skin"}-${number}`;
export const ownBakes = (fine: boolean): readonly [OwnBake, OwnBake] =>
  fine ? ["own-sleeve-1024", "own-skin-512"] : ["own-sleeve-512", "own-skin-256"];
export type BakeKind =
  | BakedSurface
  | "model-atlas"
  /** The map-sized soil of the battlefield the baker was given (src/ground-surface.ts), 1024 on a side. */
  | "ground-atlas"
  | "earth"
  | "chalk"
  | "cut-earth"
  | "ballast"
  | "ground-layers"
  | "foliage"
  | "vehicle-plate"
  | "prop-detail"
  | "cloak-wool"
  | "cloak-canvas"
  | CapeBake
  | `revetment-${Finish}`
  /** The sacking of sandbags, so many texels across (src/sandbag-cloth.ts). */
  | `sandbag-${number}`
  | WeaponBake
  | OwnBake;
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
const isSandbag = (kind: BakeKind): kind is `sandbag-${number}` => kind.startsWith("sandbag-");
const isWeaponBake = (kind: BakeKind): kind is WeaponBake => kind.startsWith("weapon-");
const isCape = (kind: BakeKind): kind is CapeBake => kind.startsWith("cape-");
const isOwnBake = (kind: BakeKind): kind is OwnBake => kind.startsWith("own-");
const inHand = (kind: BakeKind) => isWeaponBake(kind) || isOwnBake(kind);
export function bakeSurface(kind: BakeKind): SurfaceSet {
  if (kind === "model-atlas") return modelSurfaceAtlas();
  if (kind === "ground-atlas") throw Error("The ground needs its battlefield (groundSurfacePixels)");
  if (kind === "earth" || kind === "chalk") return earthPixels(512, kind === "chalk");
  if (isRevetment(kind)) return revetmentMaps(kind.slice("revetment-".length) as Finish);
  if (isSandbag(kind)) return sandbagPixels(Number(kind.split("-")[1]));
  if (isWeaponBake(kind)) {
    const [, surface, size] = kind.split("-");
    const { diffuse, normal } = drawWeaponSurface(surface as WeaponSurface, Number(size));
    return { diffuse, normal, gloss: new Uint8Array(0) };
  }
  if (isOwnBake(kind)) {
    const size = Number(kind.split("-")[2]);
    return { ...(kind.startsWith("own-sleeve") ? sleevePicture(size) : skinPixels(size)), gloss: new Uint8Array(0) };
  }
  if (isCape(kind)) {
    const [, cloth, size] = kind.split("-"),
      empty = new Uint8Array(0);
    return { diffuse: empty, normal: capePixels(cloth as CloakCloth, Number(size)), gloss: new Uint8Array(0) };
  }
  if (kind === "cloak-wool" || kind === "cloak-canvas")
    return { diffuse: cloakClothPixels(kind === "cloak-wool" ? "wool" : "canvas"), normal: new Uint8Array(0), gloss: new Uint8Array(0) };
  if (kind === "prop-detail") {
    const empty = new Uint8Array(0);
    return { diffuse: propDetailPixels(), normal: empty, gloss: new Uint8Array(0) };
  }
  if (kind === "vehicle-plate") {
    const { detail, normal } = vehiclePlatePixels();
    return { diffuse: detail, normal, gloss: new Uint8Array(0) };
  }
  if (kind === "ballast") return { diffuse: ballastPixels(), normal: new Uint8Array(0), gloss: new Uint8Array(0) };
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

// A phone's screen shows a wall's bumps and shine at a few pixels each, and its
// memory is short (tools/iphone-memory.mjs): there both are kept at half the
// size. The colours stay as they are, and so does what he holds in his hands.
const atHalf: ReadonlySet<BakeKind> = new Set<BakeKind>([...battlefieldSurfaces(true), "model-atlas", "cut-earth"]);
const halfChannels: readonly (keyof SurfaceSet)[] = ["normal", "gloss"];
/** Half as wide and half as high: each pixel is the mean of four. Pictures are square, or twice as wide as high. */
export function halved(pixels: Uint8Array): Uint8Array {
  const count = pixels.length / 4,
    width = Number.isInteger(Math.sqrt(count)) ? Math.sqrt(count) : Math.sqrt(count * 2),
    row = width * 4,
    out = new Uint8Array(pixels.length / 4);
  for (let o = 0, from = 0; o < out.length; from += row)
    for (const end = from + row; from < end; from += 8)
      for (let c = 0; c < 4; c++, o++)
        out[o] = (pixels[from + c] + pixels[from + c + 4] + pixels[from + c + row] + pixels[from + c + row + 4] + 2) >> 2;
  return out;
}
/** This bake for a phone. */
export const coarse = <T extends SurfaceSet>(kind: BakeKind, set: T): T =>
  atHalf.has(kind) ? { ...set, normal: halved(set.normal), gloss: halved(set.gloss) } : set;
/** Textures made smaller already: one that is filled again is not halved again. */
const madeSmall = new WeakSet<object>();

/** What the site has drawn while the visitor reads: all that most battlefields share. The leaves first, the one no battle begins without (src/plain-surfaces.ts), then the longest. */
export const everyPicture = (fine: boolean): BakeKind[] => {
  const sizes = weaponSurfaceSizes(fine ? "high" : "low");
  return [
    "foliage",
    "cut-earth",
    "model-atlas",
    ...weaponSurfaces.map((kind) => weaponBake(kind, sizes[kind])),
    ...ownBakes(fine),
    "vehicle-plate",
    "ground-layers",
    ...battlefieldSurfaces(false),
    "prop-detail",
    "cloak-wool",
    "cloak-canvas",
    capeBake("canvas", fine),
    capeBake("wool", fine),
  ];
};

/** What one of the workers is asked (src/surface-bake.worker.ts); it answers in the same order. */
export type BakeRequest =
  /** The battlefield, before the first job about its ground. */
  | FieldSurvey
  /** `kept`: only if it is in the store; else the answer is undefined. `coarse`: for a phone. */
  | { type: "bake"; kind: BakeKind; kept?: boolean; coarse?: boolean }
  | { type: "sky"; look: MapLook; sun: [number, number, number]; scales: readonly { size: number; scale: number; core?: number }[] }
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
  /** Between two of those: this share of a battlefield's ground. It answers "drawn", draws the rest and stops. */
  | { type: "field-ahead"; field: FieldSurvey; patches: readonly PatchJob[]; share: number; of: number };
export type GroundSet = SurfaceSet & {
  /** With the ground's own soil: what it was painted from. */
  churn?: ChurnGrid;
};
export type BakeAnswer =
  | undefined
  | GroundSet
  | GroundPatch[]
  /** The six faces of each sky asked for. */
  | Uint8Array[][]
  | PackedMesh[]
  | FarCrowns
  | BuiltPiece[];
/** A texture waiting for its pixels. */
type Filled = Pick<pc.Texture, "upload">;
export type FilledWith = { texture: Filled; kind: BakeKind; channel: keyof SurfaceSet };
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
export const bakeHands = (threads = globalThis.navigator?.hardwareConcurrency ?? 4) =>
  // Behind a page somebody reads, at most half of the machine works, this page included.
  Math.max(1, Math.min(4, behind.on ? (threads >> 1) - 1 : threads - 1));
/** Pieces of buildings made in one job. */
const piecesAJob = 40;

/** The texture's size in one colour. */
function allOver(texture: Filled, [r, g, b, a]: Uint8Array) {
  const { width, height } = texture as unknown as pc.Texture;
  return new Uint8Array(new Uint32Array(width * height).fill(((a << 24) | (b << 16) | (g << 8) | r) >>> 0).buffer);
}
const givePixels = (texture: Filled, pixels: Uint8Array) => {
  (texture as unknown as { _levels: unknown[] })._levels[0] = pixels;
};
/** Lays a texture's pixels in it. They become the texture's own copy. */
export function layPixels(texture: Filled, pixels: Uint8Array) {
  givePixels(texture, pixels);
  texture.upload();
}
/** Milliseconds pictures wait at most for the graphics driver, once the last has come. */
const longestHold = 3000;

/** Milliseconds without a word from any worker, while one has a job, after which the page takes over: a job takes a second or two. */
export const longestSilence = 45_000;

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
  /** Every texture filled so far, and with what (src/render/picture-copies.ts). */
  readonly filled: FilledWith[] = [];
  /** What stands in one colour until `sharpen` has it drawn. */
  private plainly = new Set<BakeKind>();
  /** Begun: nothing starts in one colour any more. */
  private sharpening = false;
  /** The machine has room to draw beside a battle: `sharpen` goes at it with two hands and no rests. */
  brisk = false;
  /** A phone's: bumps and shine at half the size (`coarse`). */
  lean = false;
  /** When they are not all to be drawn before a battle: the colour a texture may begin in, or undefined for one worth the wait. */
  plain?: (kind: BakeKind) => SurfaceSet | undefined;
  /** The graphics driver is at the shaders: a picture sent now holds the page up until it is done with them. */
  driverBusy = () => false;
  /** Comes true once the graphics card has drawn all it was given: a picture sent before that holds the page up until then. */
  cardFree: () => Promise<unknown> = () => Promise.resolve();
  private field?: FieldSurvey;
  private silence?: ReturnType<typeof setTimeout>;
  constructor(
    private open: (() => BakePort) | undefined = typeof Worker === "undefined"
      ? undefined
      : () => new Worker(new URL("./surface-bake.worker.ts", import.meta.url), { type: "module" }),
    count = bakeHands(),
  ) {
    this.hireUpTo(count);
  }
  private hireUpTo(count: number) {
    if (!this.open) return;
    try {
      while (this.hands.length < count) this.hands.push(this.hire(this.open()));
    } catch {
      this.lose();
    }
  }
  /** The player waits now: as many hands as the machine has room for, if there is still work for them. */
  hasten(count = bakeHands()) {
    if (!this.live || !this.queue.length) return;
    this.hireUpTo(count);
    this.start();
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
      this.listen();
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
    if (this.silence === undefined) this.listen();
  }
  /** Starts the wait for the next word anew. A browser short of memory can leave a worker standing without an error. */
  private listen() {
    clearTimeout(this.silence);
    this.silence = this.hands.some(({ job }) => job) ? setTimeout(() => this.lose(), longestSilence) : undefined;
  }
  /** Starts baking these, in order; without a worker this does nothing and the page bakes on demand. */
  want(kinds: readonly BakeKind[]) {
    if (!this.live) return;
    for (const kind of kinds) {
      if (this.asked.has(kind)) continue;
      this.asked.add(kind);
      const plain = this.sharpening ? undefined : this.plain?.(kind);
      this.ask({
        message: this.picture(kind, !!plain),
        done: (set) => {
          if (set) return this.arrived(kind, set as GroundSet);
          this.plainly.add(kind);
          for (const { texture, channel } of this.owed.get(kind) ?? []) this.lay(texture, allOver(texture, plain![channel]));
        },
      });
    }
  }
  private picture(kind: BakeKind, kept = false): BakeRequest {
    return { type: "bake", kind, ...(kept && { kept }), ...(this.lean && { coarse: true }) };
  }
  private arrived(kind: BakeKind, set: GroundSet) {
    this.baked.set(kind, set);
    for (const { texture, channel } of this.owed.get(kind) ?? []) this.lay(texture, set[channel]);
    this.owed.delete(kind);
    if (set.churn && this.surveyed) layChurn(this.surveyed, set.churn);
  }
  /** Jobs the workers have still to do. */
  get jobsLeft() {
    return this.queue.length + this.hands.filter(({ job }) => job).length;
  }
  /** Something stands in one colour. */
  get blunt() {
    return this.live && this.plainly.size > 0;
  }
  /** Has what stands in one colour drawn, once the battle is on, after these other jobs: unless `brisk`, one at a time, with as long a rest after each, for the battle needs the machine more. */
  async sharpen(first: readonly (() => Promise<unknown>)[] = []) {
    this.sharpening = true;
    // What he holds in his hands first.
    const kinds = [...this.plainly].sort((a, b) => Number(inHand(b)) - Number(inHand(a)));
    const draw = (kind: BakeKind) => {
      this.ask({
        message: this.picture(kind),
        done: async (set) => {
          await this.cardFree();
          this.plainly.delete(kind);
          this.arrived(kind, set as GroundSet);
          this.wake();
        },
      });
      return this.until(() => !this.plainly.has(kind));
    };
    if (!this.brisk) this.spare();
    const jobs = [...first, ...kinds.map((kind) => () => draw(kind))],
      goThrough = async () => {
        for (let job = jobs.shift(); job && this.live; job = jobs.shift()) {
          const began = performance.now();
          await job();
          const took = performance.now() - began;
          if (!this.brisk) await new Promise((done) => setTimeout(done, took));
        }
      };
    await Promise.all(this.brisk ? [goThrough(), goThrough()] : [goThrough()]);
    await this.until(() => !this.owed.size);
    if (this.live) this.finish();
  }
  /** The page's copy of this picture is gone (src/render/picture-copies.ts): whoever wants it again has it drawn again. */
  forget(kind: BakeKind) {
    if (!this.plainly.has(kind) && this.baked.delete(kind)) this.asked.delete(kind);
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
    if (this.lean && atHalf.has(kind) && halfChannels.includes(channel) && !madeSmall.has(texture)) {
      const made = texture as pc.Texture;
      made.resize(made.width / 2, made.height / 2);
      madeSmall.add(texture);
    }
    this.filled.push({ texture, kind, channel });
    this.want([kind]);
    const set = this.baked.get(kind);
    if (set) return this.lay(texture, set[channel]);
    if (this.plainly.has(kind)) this.lay(texture, allOver(texture, this.plain!(kind)![channel]));
    this.owed.set(kind, [...(this.owed.get(kind) ?? []), { texture, channel }]);
  }
  /** The end of the build: waits for every pixel owed. The page bakes what lost workers never sent. */
  *settle(bake: (kind: BakeKind) => SurfaceSet = bakeSurface): Work {
    if (this.live) yield this.until(() => [...this.owed.keys()].every((kind) => this.plainly.has(kind)) && !this.unanswered.size);
    for (const [kind, textures] of this.owed) {
      if (this.live && this.plainly.has(kind)) continue;
      this.owed.delete(kind);
      const set = this.lean ? coarse(kind, bake(kind)) : bake(kind);
      for (const { texture, channel } of textures) layPixels(texture, set[channel]);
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
  /** One at a time from now on: the others put what they drew away and stop, for each holds memory a phone needs for the battle. */
  private spare() {
    const idle = this.hands.filter(({ job }) => !job),
      go = new Set(idle.slice(idle.length === this.hands.length ? 1 : 0));
    this.hands = this.hands.filter((hand) => !go.has(hand));
    for (const { port } of go) {
      port.onerror = null;
      port.postMessage({ type: "keep" });
    }
  }
  /** The battlefield is built: they put what they drew away for the next one, and stop by themselves. */
  finish() {
    for (const hand of this.hands.splice(0)) hand.port.postMessage({ type: "keep" });
    this.dispose();
  }
  dispose() {
    clearTimeout(this.silence);
    for (const { port } of this.hands) port.terminate();
    this.hands = [];
    this.queue = [];
    for (const lost of this.unanswered) lost();
    this.unanswered.clear();
    this.wake();
  }
}
