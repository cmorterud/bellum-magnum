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

export class KeptPictures {
  private readonly base: string;
  private opened?: Promise<Shelf | undefined>;
  private waiting: (() => Promise<void>)[] = [];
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
      return await (await this.shelf())?.match(this.address(name));
    } catch {
      return undefined;
    }
  }
  /** What was kept under this name, or undefined: then draw it. */
  async take(name: string): Promise<Uint8Array[] | undefined> {
    const found = await this.find(name);
    if (!found) return undefined;
    try {
      const sizes = JSON.parse(found.headers.get(sizesHeader) ?? "") as number[],
        bytes = await found.arrayBuffer();
      if (sizes.reduce((sum, n) => sum + n, 0) !== bytes.byteLength) return undefined;
      let at = 0;
      return sizes.map((n) => new Uint8Array(bytes, (at += n) - n, n));
    } catch {
      return undefined;
    }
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
  async write() {
    for (const one of this.waiting.splice(0)) {
      try {
        await one();
      } catch {
        return;
      }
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
