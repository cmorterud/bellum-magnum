// What a worker has drawn, kept in the browser for the next battle. The
// textures (src/surface-bake.ts) are pure functions of the game's code, and
// drawing them takes a dozen seconds of work: a browser that has done it once
// reads them back in a few hundredths. Kept under the version of the code that
// drew them, so a changed texture is drawn again and the old ones are thrown out.
// Nothing here is about the player; the privacy page says so.
import { savedPictures } from "./save-store";

/** Named byte arrays, in order. */
export type Parts = readonly Uint8Array[];
type Shelf = Pick<Cache, "match" | "put" | "delete" | "keys">;

const sizesHeader = "x-sizes";
const packing = "deflate-raw";
const fieldMark = "field-";
/** Longest a reading waits for the store, in ms: drawing it again takes a second or two, and a battle waits for it. */
const patience = 5000;
/** The name of something that belongs to one battlefield, which goes when there are newer ones enough. */
export const ofField = (name: string) => `${fieldMark}${name}`;
/** Entries of `ofField` kept, some 70 a large map: about the last four, and 45 MB each. */
export const fieldEntries = 280;

type Numbers = Float32Array | Float64Array | Uint8Array | Uint16Array | Uint32Array;
const arrays = { Float32Array, Float64Array, Uint8Array, Uint16Array, Uint32Array };
/** Where an array stood in a value: its kind, and which of the parts it is. */
type Place = { $array: keyof typeof arrays; part: number };
const isPlace = (v: unknown): v is Place => !!v && typeof v === "object" && "$array" in v;

/** A value taken apart into its arrays and the outline they stood in. */
function takeApart(value: unknown) {
  const parts: Uint8Array[] = [];
  const outline = JSON.stringify(value, (_, v: unknown) => {
    if (!ArrayBuffer.isView(v)) return v;
    parts.push(new Uint8Array(v.buffer, v.byteOffset, v.byteLength));
    return { $array: v.constructor.name, part: parts.length - 1 };
  });
  return { outline, parts };
}
/** Each array comes back in memory of its own, to be handed on by itself. */
const putTogether = (outline: string, parts: readonly Uint8Array[]): unknown =>
  JSON.parse(outline, (_, v: unknown): unknown => {
    if (!isPlace(v)) return v;
    const make = arrays[v.$array] as unknown as new (memory: ArrayBuffer) => Numbers;
    return new make(parts[v.part].slice().buffer);
  });

export class KeptPictures {
  private readonly base: string;
  private opened?: Promise<Shelf | undefined>;
  private waiting: (() => Promise<void>)[] = [];
  private bulky: (() => Promise<void>)[] = [];
  /** `version` changes whenever the code that draws does; without one nothing is kept. */
  constructor(
    private readonly version: string | undefined,
    origin: string,
    private readonly open: () => Promise<Shelf> = () => caches.open(savedPictures),
  ) {
    // Never fetched: the store files its entries under addresses.
    this.base = `${origin}/drawn/`;
  }
  private address(name: string) {
    return `${this.base}${this.version}/${encodeURIComponent(name)}`;
  }
  /** The store, without what another version of the game left there. Undefined where the browser keeps nothing. */
  private shelf() {
    this.opened ??= (async () => {
      if (!this.version) return undefined;
      try {
        const shelf = await this.open();
        const old = (await shelf.keys()).filter((entry) => !entry.url.startsWith(this.address("")));
        await Promise.all(old.map((entry) => shelf.delete(entry)));
        return shelf;
      } catch {
        return undefined;
      }
    })();
    return this.opened;
  }
  /** Whether this browser keeps anything. */
  async works() {
    return !!(await this.shelf());
  }
  async has(name: string) {
    return !!(await this.find(name));
  }
  private async find(name: string) {
    try {
      return await soon((async () => (await this.shelf())?.match(this.address(name)))());
    } catch {
      return undefined;
    }
  }
  /** What was kept under this name, or undefined: then draw it. */
  async take(name: string): Promise<Uint8Array[] | undefined> {
    const found = await this.find(name);
    if (!found) return undefined;
    try {
      return cut(await soon(found.arrayBuffer()), found.headers.get(sizesHeader));
    } catch {
      return undefined;
    }
  }
  /** What `keepPacked` kept under this name, or undefined. */
  async takePacked<T>(name: string): Promise<T | undefined> {
    const found = await this.find(name);
    if (!found?.body) return undefined;
    try {
      const [outline, ...parts] = cut(
        await soon(new Response(found.body.pipeThrough(new DecompressionStream(packing))).arrayBuffer()),
        found.headers.get(sizesHeader),
      );
      return putTogether(new TextDecoder().decode(outline), parts) as T;
    } catch {
      return undefined;
    }
  }
  /**
   * Copies a value made of plain parts and number arrays, to be written by `writePacked`: a battlefield's
   * ground and buildings are 80 MB as they are drawn, and a third of that packed.
   */
  keepPacked(name: string, value: unknown) {
    if (!this.version || typeof CompressionStream === "undefined") return;
    const { outline, parts } = takeApart(value),
      all = [new TextEncoder().encode(outline), ...parts],
      copy = new Blob(all as BlobPart[]),
      headers = { [sizesHeader]: JSON.stringify(all.map((p) => p.byteLength)) };
    this.bulky.push(async () => {
      const shelf = await this.shelf();
      if (!shelf) return;
      const packed = await new Response(copy.stream().pipeThrough(new CompressionStream(packing))).blob();
      await shelf.put(this.address(name), new Response(packed, { headers }));
    });
  }
  /** Copies the parts at once, to be written when there is time for it (`write`). */
  keep(name: string, parts: Parts) {
    if (!this.version) return;
    const copy = new Blob(parts as readonly BlobPart[] as BlobPart[]),
      headers = { [sizesHeader]: JSON.stringify(parts.map((p) => p.byteLength)) };
    this.waiting.push(async () => {
      await (await this.shelf())?.put(this.address(name), new Response(copy, { headers }));
    });
  }
  /** Writes what is waiting. A full or closed store keeps nothing, and the game goes on without it. */
  write() {
    return writeOut(this.waiting);
  }
  /** Packs and writes the bulky ones, which takes a second or two of work in all, and lets the oldest battlefields go. */
  async writePacked() {
    await writeOut(this.bulky);
    try {
      const shelf = await this.shelf(),
        // In the order they were put there.
        ofFields = (await shelf?.keys())?.filter(({ url }) => url.startsWith(this.address(fieldMark))) ?? [];
      for (const entry of ofFields.slice(0, Math.max(0, ofFields.length - fieldEntries))) await shelf!.delete(entry);
    } catch {
      /* the store is closed: nothing to clear */
    }
  }
}

/** What the store gives, or a failure once that has taken too long. */
function soon<T>(asked: Promise<T>): Promise<T> {
  let clock: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, fail) => {
    clock = setTimeout(() => fail(Error("The store did not answer")), patience);
  });
  return Promise.race([asked, late]).finally(() => clearTimeout(clock));
}
/** The parts of these sizes, one after another in the bytes. */
function cut(bytes: ArrayBuffer, sizesText: string | null) {
  const sizes = JSON.parse(sizesText ?? "") as number[];
  if (sizes.reduce((sum, n) => sum + n, 0) !== bytes.byteLength) throw Error("Cut short");
  let at = 0;
  return sizes.map((n) => new Uint8Array(bytes, (at += n) - n, n));
}
async function writeOut(waiting: (() => Promise<void>)[]) {
  for (const one of waiting.splice(0)) {
    try {
      await one();
    } catch {
      return;
    }
  }
}

/** A short name for a value: the same for equal ones, another for any other that comes up in practice. */
export function fingerprint(value: unknown): string {
  let a = 0x811c9dc5,
    b = 0x9e3779b9;
  const mix = (n: number) => {
    a = Math.imul(a ^ n, 0x01000193);
    b = Math.imul(b ^ (n >>> 7) ^ a, 0x5bd1e995);
    b ^= b >>> 15;
  };
  const text = JSON.stringify(value, (_, v: unknown) => {
    if (!ArrayBuffer.isView(v)) return v;
    const bytes = new Uint8Array(v.buffer, v.byteOffset, v.byteLength),
      whole = v.byteOffset % 4 === 0 ? new Uint32Array(v.buffer, v.byteOffset, v.byteLength >> 2) : [];
    for (let i = 0; i < whole.length; i++) mix(whole[i]);
    for (let i = whole.length * 4; i < bytes.length; i++) mix(bytes[i]);
    return bytes.length;
  });
  for (let i = 0; i < text.length; i++) mix(text.charCodeAt(i));
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}
