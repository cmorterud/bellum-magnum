// Bakes surface textures, and shapes and paints a battlefield's ground, off
// the main thread (src/surface-bake.ts). Several run at once.
// A texture drawn before, on this browser and by this code, is read back instead.
import { buildPiece } from "./built-pieces";
import { churnOf, groundSurfacePixels } from "./ground-surface";
import { GroundShaper } from "./ground-work";
import { skyCubemapFaces } from "./sky";
import { viewHandGeometry } from "./view-hand";
import { fingerprint, KeptPictures } from "./kept-pictures";
import { bakeSurface, everyPicture, type BakeAnswer, type BakeKind, type BakeRequest, type GroundSet } from "./surface-bake";

let field: Extract<BakeRequest, { type: "ground" }> | undefined, shaper: GroundShaper | undefined;
// A built worker's address carries a fingerprint of its code; a dev server's doesn't.
const kept = new KeptPictures(import.meta.env.PROD ? self.location.pathname.split("/").pop() : undefined, self.location.origin);

/** Its name in the store: the ground goes by all that it is painted from. */
const nameOf = (kind: BakeKind) => (kind === "ground-atlas" ? `ground-${fingerprint(field!.map)}` : kind);

function draw(kind: BakeKind): GroundSet {
  return kind === "ground-atlas" ? { ...groundSurfacePixels(field!.map), churn: churnOf(field!.map) } : bakeSurface(kind);
}

async function bake(kind: BakeKind): Promise<GroundSet> {
  const name = nameOf(kind),
    found = await kept.take(name);
  if (found) {
    const [diffuse, normal, gloss, size, values] = found;
    if (!size) return { diffuse, normal, gloss };
    const [columns, rows] = new Uint32Array(size.slice().buffer);
    return { diffuse, normal, gloss, churn: { columns, rows, values: new Float32Array(values.slice().buffer) } };
  }
  const { diffuse, normal, gloss, churn } = draw(kind),
    bytes = (v: Uint32Array | Float32Array) => new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
  kept.keep(name, [diffuse, normal, gloss, ...(churn ? [bytes(new Uint32Array([churn.columns, churn.rows])), bytes(churn.values)] : [])]);
  return { diffuse, normal, gloss, churn };
}

/** A battlefield's sky: six faces at each scale. */
async function hang(message: Extract<BakeRequest, { type: "sky" }>): Promise<Uint8Array[][]> {
  const name = `sky-${fingerprint(message)}`,
    found = await kept.take(name);
  if (found) return message.scales.map((_, i) => found.slice(i * 6, i * 6 + 6));
  const skies = message.scales.map(({ size, scale }) => skyCubemapFaces(message.look, message.sun, size, scale));
  kept.keep(name, skies.flat());
  return skies;
}

function answer(message: Exclude<BakeRequest, { type: "ground" | "keep" | "ahead" }>): BakeAnswer | Promise<BakeAnswer> {
  if (message.type === "patches") {
    shaper ??= new GroundShaper(field!.ground, field!.cuts);
    return message.keys.map((key, i) => shaper!.shape(key, message.craters[i]));
  }
  if (message.type === "pieces") return message.pieces.map(buildPiece);
  if (message.type === "sky") return hang(message);
  if (message.type === "hands") return message.poses.map(([side, pose]) => viewHandGeometry(side, pose));
  return bake(message.kind);
}

/** Draws its share of what no battlefield does without, for the store alone. */
async function drawAhead({ fine, share, of }: Extract<BakeRequest, { type: "ahead" }>) {
  if (!(await kept.works())) return;
  for (const [i, kind] of everyPicture(fine).entries()) {
    if (i % of !== share || (await kept.has(kind))) continue;
    await bake(kind);
    await kept.write();
  }
}

/** Every array in an answer goes to the page itself, not a copy of it. */
function handOver(value: unknown, buffers: Set<ArrayBuffer>) {
  if (ArrayBuffer.isView(value)) buffers.add(value.buffer as ArrayBuffer);
  else if (value && typeof value === "object") for (const part of Object.values(value)) handOver(part, buffers);
}

self.onmessage = async (e: MessageEvent<BakeRequest>) => {
  const message = e.data;
  if (message.type === "ground") {
    field = message;
    return;
  }
  if (message.type === "keep" || message.type === "ahead") {
    await (message.type === "keep" ? kept.write() : drawAhead(message));
    self.close();
    return;
  }
  const made = await answer(message),
    buffers = new Set<ArrayBuffer>();
  handOver(made, buffers);
  (self as unknown as Worker).postMessage(made, [...buffers]);
};
