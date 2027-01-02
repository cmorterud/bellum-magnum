// Bakes surface textures, and shapes and paints a battlefield's ground, off
// the main thread (src/surface-bake.ts). Several run at once.
// A texture drawn before, on this browser and by this code, is read back instead.
import { buildPiece } from "./built-pieces";
import { farCrownArrays } from "./foliage";
import type { FieldSurvey, PatchJob } from "./field-survey";
import { churnOf, groundSurfacePixels } from "./ground-surface";
import { GroundShaper } from "./ground-work";
import { skyCubemapFaces } from "./sky";
import { packMesh, viewHandGeometry } from "./view-hand";
import { fingerprint, KeptPictures, ofField } from "./kept-pictures";
import { bakeSurface, coarse, everyPicture, type BakeAnswer, type BakeKind, type BakeRequest, type GroundSet } from "./surface-bake";

let field: FieldSurvey | undefined, shaper: GroundShaper | undefined;
const packLaterMs = 8000;
// A built worker's address carries a fingerprint of its code; a dev server's doesn't.
const kept = new KeptPictures(import.meta.env.PROD ? self.location.pathname.split("/").pop() : undefined, self.location.origin);

/** Its name in the store: the ground goes by all that it is painted from. */
const nameOf = (kind: BakeKind) => (kind === "ground-atlas" ? ofField(`ground-${fingerprint(field!.map)}`) : kind);

function draw(kind: BakeKind): GroundSet {
  return kind === "ground-atlas" ? { ...groundSurfacePixels(field!.map), churn: churnOf(field!.map) } : bakeSurface(kind);
}

async function bake(kind: BakeKind, keptOnly = false): Promise<GroundSet | undefined> {
  const name = nameOf(kind),
    found = await kept.take(name);
  if (found) {
    const [diffuse, normal, gloss, size, values] = found;
    if (!size) return { diffuse, normal, gloss };
    const [columns, rows] = new Uint32Array(size.slice().buffer);
    return { diffuse, normal, gloss, churn: { columns, rows, values: new Float32Array(values.slice().buffer) } };
  }
  if (keptOnly) return undefined;
  const { diffuse, normal, gloss, churn } = draw(kind),
    bytes = (v: Uint32Array | Float32Array) => new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
  kept.keep(name, [diffuse, normal, gloss, ...(churn ? [bytes(new Uint32Array([churn.columns, churn.rows])), bytes(churn.values)] : [])]);
  return { diffuse, normal, gloss, churn };
}

/** A battlefield's sky: six faces at each scale. */
async function hang(message: Extract<BakeRequest, { type: "sky" }>): Promise<Uint8Array[][]> {
  const name = ofField(`sky-${fingerprint(message)}`),
    found = await kept.take(name);
  if (found) return message.scales.map((_, i) => found.slice(i * 6, i * 6 + 6));
  const skies = message.scales.map(({ size, scale, core }) => skyCubemapFaces(message.look, message.sun, size, scale, core));
  kept.keep(name, skies.flat());
  return skies;
}

/** The name of the ground given, worked out once: it has every height of the map in it. */
let groundName: string | undefined;
function patchesName(job: PatchJob) {
  groundName ??= fingerprint([field!.ground, field!.cuts]);
  return ofField(`patches-${fingerprint([groundName, job])}`);
}
async function keeping<T>(name: string, make: () => T): Promise<T> {
  const found = await kept.takePacked<T>(name);
  if (found) return found;
  const made = make();
  kept.keepPacked(name, made);
  return made;
}

function answer(message: Exclude<BakeRequest, { type: "ground" | "keep" | "ahead" | "field-ahead" }>): BakeAnswer | Promise<BakeAnswer> {
  if (message.type === "patches") {
    const shape = () => {
      shaper ??= new GroundShaper(field!.ground, field!.cuts, true);
      return message.keys.map((key, i) => shaper!.shape(key, message.craters[i]));
    };
    return message.keep ? keeping(patchesName(message), shape) : shape();
  }
  if (message.type === "pieces") {
    const build = () => message.pieces.map(buildPiece);
    return message.keep ? keeping(ofField(`pieces-${fingerprint(message)}`), build) : build();
  }
  if (message.type === "sky") return hang(message);
  if (message.type === "crowns") return keeping(ofField(`crowns-${fingerprint(message)}`), () => farCrownArrays(message.boxes));
  if (message.type === "hands")
    return keeping(`hands-${fingerprint(message)}`, () => message.poses.map(([side, pose]) => packMesh(viewHandGeometry(side, pose))));
  const made = bake(message.kind, message.kept);
  return message.coarse ? made.then((set) => set && coarse(message.kind, set)) : made;
}

/** Kept open while the visitor reads: the first one starts the graphics driver, 0.3 s that the battle would wait for. */
let card: unknown;

type FieldAhead = Extract<BakeRequest, { type: "field-ahead" }>;
/** The ground of the battlefield picked, once it is surveyed. */
let ground: FieldAhead | undefined, surveyed: ((job: FieldAhead) => void) | undefined;

/** Draws its share of what no battlefield does without, for the store alone, and the ground as soon as it can: no battle begins before that. */
async function drawAhead({ fine, share, of }: Extract<BakeRequest, { type: "ahead" }>) {
  if (!share && typeof OffscreenCanvas !== "undefined") card = new OffscreenCanvas(1, 1).getContext("webgl2");
  const works = await kept.works();
  let shaped = false;
  const shape = async (job: FieldAhead) => {
    shaped = true;
    if (works) await shapeAhead(job);
    // The website goes on to the battle itself (src/site/draw-ahead.ts).
    self.postMessage("drawn");
  };
  for (const [i, kind] of works ? everyPicture(fine).entries() : []) {
    if (i % of !== share || (await kept.has(kind))) continue;
    await bake(kind);
    await kept.write();
    // Whatever has come meanwhile is heard.
    await new Promise((done) => setTimeout(done));
    if (ground && !shaped) await shape(ground);
  }
  if (!shaped) await shape(ground ?? (await new Promise((done) => (surveyed = done))));
  self.close();
}

/** Its share of the ground of the battlefield the visitor has picked, for the store alone too. */
async function shapeAhead({ field: given, patches, share, of }: FieldAhead) {
  field = given;
  const jobs = [...(field.map.terrain ? [{ type: "bake", kind: "ground-atlas" } as const] : []), ...patches];
  for (const [i, job] of jobs.entries()) {
    if (i % of !== share || (await kept.has(job.type === "bake" ? nameOf(job.kind) : patchesName(job)))) continue;
    await answer(job);
    await kept.write();
    await kept.writePacked();
  }
}

/** Every array in an answer goes to the page itself, not a copy of it. */
function handOver(value: unknown, buffers: Set<ArrayBuffer>) {
  if (ArrayBuffer.isView(value)) buffers.add(value.buffer as ArrayBuffer);
  else if (value && typeof value === "object") for (const part of Object.values(value)) handOver(part, buffers);
}

self.onmessage = (e: MessageEvent<BakeRequest>) => {
  // A failure in a promise never reaches the page, which would wait for its answer for ever: told, it draws this itself.
  attend(e.data).catch((error) => self.reportError(error));
};
async function attend(message: BakeRequest) {
  if (message.type === "ground") {
    field = message;
    return;
  }
  if (message.type === "ahead") {
    await drawAhead(message);
    return;
  }
  if (message.type === "field-ahead") {
    ground = message;
    surveyed?.(message);
    return;
  }
  if (message.type === "keep") {
    field = shaper = undefined;
    await kept.write();
    // The page is adding the soldiers now, and needs the machine more than this does.
    await new Promise((done) => setTimeout(done, packLaterMs));
    await kept.writePacked();
    self.close();
    return;
  }
  const made = await answer(message),
    buffers = new Set<ArrayBuffer>();
  handOver(made, buffers);
  (self as unknown as Worker).postMessage(made, [...buffers]);
}
