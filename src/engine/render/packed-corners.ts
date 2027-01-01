import * as pc from "playcanvas";
import { destroyBuffer } from "./give-back";
import { fineFace } from "./fine-faces";

// The batcher and the ground write everything about a corner in whole floats:
// 64 bytes, of which its place needs 12. A direction or a colour is as good in
// 2 bytes or 1 a number, and the shader gets the same numbers, since the card
// turns them back on the way. So they are kept that way in the large buffers,
// on the page and on the card, where 300 MB of Spring Offensive's shapes made
// Firefox run out of memory (January 2027).

export type Element = {
  name: string;
  dataType: number;
  numComponents: number;
  normalize: boolean;
  offset: number;
  stride: number;
  size: number;
};
type Packing = { type: number; whole: number; least: number };

const packings: Record<string, Packing> = {
  // Shading along a smooth slope shows steps in 1 byte.
  [pc.SEMANTIC_NORMAL]: { type: pc.TYPE_INT16, whole: 32767, least: -1 },
  // Turns the small bumps of a picture, no more.
  [pc.SEMANTIC_TANGENT]: { type: pc.TYPE_INT8, whole: 127, least: -1 },
  [pc.SEMANTIC_COLOR]: { type: pc.TYPE_UINT8, whole: 255, least: 0 },
};
/** What `fineFace` is in a packed colour. */
export const fineFacePacked = Math.round(fineFace * 255);

const float = ({ name, dataType, numComponents: n, asInt }: Element & { asInt?: boolean }) =>
  !!packings[name] && dataType === pc.TYPE_FLOAT32 && n >= 3 && !asInt;

/** Whether there is a smaller way to keep this kind of number. */
export const packs = (name: string) => !!packings[name];
/** An element as it is described to the engine, packed or as it is. Packed ones have four numbers, to end on a whole word. */
export const described = (
  { name, dataType, numComponents, normalize }: Pick<Element, "name" | "dataType" | "numComponents" | "normalize">,
  packed: boolean,
) =>
  packed
    ? { semantic: name, components: 4, type: packings[name].type, normalize: true }
    : { semantic: name, components: numComponents, type: dataType, normalize };

// The batcher turns a piece's directions with the piece, and a tree eight times
// as tall as it is wide leaves them longer or shorter than one. Every shader
// makes them one again, so a long one is packed at that length.
const isDirection = (name: string) => name === pc.SEMANTIC_NORMAL || name === pc.SEMANTIC_TANGENT;

/** Whether a packed number can say what each of these does. */
export function packable(name: string, numbers: Float32Array) {
  const { least } = packings[name];
  if (isDirection(name)) return numbers.every(Number.isFinite);
  // A number that is none fails too.
  for (let i = 0; i < numbers.length; i++) if (!(numbers[i] >= least && numbers[i] <= 1)) return false;
  return true;
}

/** Packs `numbers`, so many a corner, into memory from byte `at` on. Returns the bytes written. */
export function pack(name: string, numbers: Float32Array, components: number, memory: ArrayBuffer, at: number) {
  const { type, whole, least } = packings[name],
    corners = numbers.length / components,
    Kind = type === pc.TYPE_INT16 ? Int16Array : type === pc.TYPE_INT8 ? Int8Array : Uint8Array,
    to = new Kind(memory, at, corners * 4);
  const direction = isDirection(name);
  for (let v = 0, i = 0, o = 0; v < corners; v++, o += 4) {
    const long = direction ? Math.hypot(numbers[i], numbers[i + 1], numbers[i + 2]) : 1,
      fit = long > 1 ? 1 / long : 1;
    for (let c = 0; c < components; c++, i++)
      to[o + c] = Math.round(Math.min(1, Math.max(least, c < 3 ? numbers[i] * fit : numbers[i])) * whole);
  }
  return to.byteLength;
}

/** A buffer's numbers of one kind, which lie together. */
export const numbersOf = (buffer: pc.VertexBuffer, { offset, numComponents }: Element, first = 0, corners = buffer.numVertices) =>
  new Float32Array(buffer.lock() as ArrayBuffer, offset + first * numComponents * 4, corners * numComponents);

/** Which of a buffer's elements can be packed. Its kinds of numbers must each lie together. */
export const packedElements = (buffer: pc.VertexBuffer) =>
  (buffer.format.elements as unknown as Element[]).map((e) => float(e) && e.stride === e.size && packable(e.name, numbersOf(buffer, e)));

/** Gives a mesh a packed buffer in place of its own, which has not been sent yet. */
export function packMesh(mesh: pc.Mesh) {
  const own = mesh.vertexBuffer;
  if (!own || (own.format as unknown as { interleaved: boolean }).interleaved) return;
  const elements = own.format.elements as unknown as Element[],
    packed = packedElements(own);
  if (!packed.includes(true)) return;
  const device = own.device,
    format = new pc.VertexFormat(
      device,
      elements.map((e, i) => described(e, packed[i])),
      own.numVertices,
    ),
    buffer = new pc.VertexBuffer(device, format, own.numVertices, { usage: own.getUsage() }),
    memory = buffer.lock() as ArrayBuffer,
    from = new Uint8Array(own.lock() as ArrayBuffer);
  (format.elements as unknown as Element[]).forEach(({ offset }, i) => {
    const e = elements[i];
    if (packed[i]) pack(e.name, numbersOf(own, e), e.numComponents, memory, offset);
    else new Uint8Array(memory).set(from.subarray(e.offset, e.offset + e.size * own.numVertices), offset);
  });
  destroyBuffer(own);
  mesh.vertexBuffer = buffer;
  buffer.unlock();
}
