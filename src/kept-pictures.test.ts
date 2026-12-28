import { describe, expect, it } from "vitest";
import { fingerprint, KeptPictures } from "./kept-pictures";

/** The browser's Cache, as far as it is used. */
function shelf() {
  const entries = new Map<string, Response>();
  return {
    entries,
    match: async (url: unknown) => entries.get(String(url))?.clone(),
    put: async (url: unknown, response: Response) => void entries.set(String(url), response),
    delete: async (entry: unknown) => entries.delete((entry as Request).url),
    keys: async () => [...entries.keys()].map((url) => ({ url }) as Request),
  } as never as Pick<Cache, "match" | "put" | "delete" | "keys"> & { entries: Map<string, Response> };
}
const site = "https://game.invalid";

describe("kept pictures", () => {
  it("gives back what was kept, part by part", async () => {
    const store = shelf(),
      kept = new KeptPictures("bake-1.js", site, async () => store),
      parts = [new Uint8Array([1, 2, 3]), new Uint8Array(0), new Uint8Array([4])];
    expect(await kept.take("wood")).toBeUndefined();
    kept.keep("wood", parts);
    // It is a copy: the worker hands its own arrays to the page.
    parts[0].fill(9);
    expect(store.entries.size).toBe(0);
    await kept.write();
    expect((await kept.take("wood"))?.map((p) => [...p])).toEqual([[1, 2, 3], [], [4]]);
    expect(await kept.has("wood")).toBe(true);
  });
  it("throws out what another version of the game drew", async () => {
    const store = shelf(),
      before = new KeptPictures("bake-1.js", site, async () => store);
    before.keep("wood", [new Uint8Array(4)]);
    await before.write();
    const now = new KeptPictures("bake-2.js", site, async () => store);
    expect(await now.take("wood")).toBeUndefined();
    expect(store.entries.size).toBe(0);
  });
  it("does without a store that is closed, full or not wanted", async () => {
    const closed = new KeptPictures("v", site, () => Promise.reject(new Error("private window")));
    closed.keep("wood", [new Uint8Array(4)]);
    await closed.write();
    expect(await closed.take("wood")).toBeUndefined();
    expect(await closed.works()).toBe(false);
    const full = new KeptPictures("v", site, async () => ({ ...shelf(), put: () => Promise.reject(new Error("quota")) }));
    full.keep("wood", [new Uint8Array(4)]);
    await full.write();
    expect(await full.take("wood")).toBeUndefined();
    expect(await new KeptPictures(undefined, site, async () => shelf()).works()).toBe(false);
  });
  it("names equal grounds alike and others apart", () => {
    const ground = (n: number) => ({ id: "field", grid: new Float32Array([1, 2, n]), marks: new Uint8Array([1, 2, 3, 4, n]) });
    expect(fingerprint(ground(3))).toBe(fingerprint(ground(3)));
    expect(fingerprint(ground(3))).not.toBe(fingerprint(ground(4)));
    expect(fingerprint({ a: 1 })).not.toBe(fingerprint({ a: 2 }));
  });
});
