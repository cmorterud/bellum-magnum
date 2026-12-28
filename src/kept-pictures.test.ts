import { describe, expect, it, vi } from "vitest";
import { fieldEntries, fingerprint, KeptPictures, ofField } from "./kept-pictures";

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
  it("packs a value of arrays, and gives each back exactly, in memory of its own", async () => {
    const store = shelf(),
      kept = new KeptPictures("bake-1.js", site, async () => store),
      ground = [
        { key: "0,-1", positions: new Float32Array([0.1, -0, 3e-9]), indices: new Uint16Array([0, 1, 2]), tangents: undefined },
        { key: "0,0", positions: new Float32Array(3000).fill(1.5), indices: new Uint32Array([70_000]), plain: [0.1, 1 / 3] },
      ];
    kept.keepPacked("patches", ground);
    await kept.write();
    // Packing waits for its own turn.
    expect(store.entries.size).toBe(0);
    await kept.writePacked();
    const [stored] = store.entries.values();
    expect((await stored.clone().arrayBuffer()).byteLength).toBeLessThan(2000);
    const back = await kept.takePacked<typeof ground>("patches");
    expect(back).toEqual([{ key: "0,-1", positions: ground[0].positions, indices: ground[0].indices }, ground[1]]);
    expect(back![0].positions.buffer).not.toBe(back![1].positions.buffer);
    expect(await kept.takePacked("another")).toBeUndefined();
  });
  it("goes on without a store that does not answer", async () => {
    vi.useFakeTimers();
    try {
      const never = new Promise<never>(() => {}),
        kept = new KeptPictures("bake-1.js", site, async () => ({ ...shelf(), match: () => never }));
      const asked = Promise.all([
        kept.take("wood"),
        kept.takePacked("patches"),
        new KeptPictures("bake-1.js", site, () => never).take("wood"),
      ]);
      await vi.advanceTimersByTimeAsync(5000);
      expect(await asked).toEqual([undefined, undefined, undefined]);
    } finally {
      vi.useRealTimers();
    }
  });
  it("lets the oldest battlefields go, and nothing that all of them share", async () => {
    const kept = new KeptPictures(
      "bake-1.js",
      site,
      (
        (store) => async () =>
          store
      )(shelf()),
    );
    kept.keep("wood", [new Uint8Array(1)]);
    for (let i = 0; i < fieldEntries + 2; i++) kept.keep(ofField(`ground-${i}`), [new Uint8Array(1)]);
    await kept.write();
    await kept.writePacked();
    expect(await kept.has("wood")).toBe(true);
    expect(await kept.has(ofField("ground-1"))).toBe(false);
    expect(await kept.has(ofField("ground-2"))).toBe(true);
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
