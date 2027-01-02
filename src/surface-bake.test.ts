import { describe, expect, it, vi } from "vitest";
import { architecturePixels } from "./architecture-surfaces";
import { surfacePixels } from "./battlefield-look";
import {
  bakeSurface,
  battlefieldSurfaces,
  coarse,
  halved,
  longestSilence,
  SurfaceBaker,
  surfaceSize,
  weaponBake,
  type BakeAnswer,
  type BakeRequest,
  type SurfaceSet,
} from "./surface-bake";
import { loadCoopBattle } from "./coop/maps";
import { coopMapIds, type CoopMapId } from "./coop/protocol";
import { finish, runSliced } from "./engine/sliced-work";
import { groundSurfacePixels } from "./ground-surface";
import { paintedMap } from "./field-survey";
import type { GroundPatch } from "./ground-work";
import type { MapDefinition } from "./map";
import { weaponSurfaceMaps, weaponSurfaceSizes } from "./weapon-surfaces";

describe("surface bake", () => {
  it("bakes the pixels the renderer would", () => {
    // Compared as bytes: a million values one by one takes seconds on a slow machine.
    expect(Buffer.from(bakeSurface("plaster").diffuse).equals(Buffer.from(surfacePixels("plaster", 512).diffuse))).toBe(true);
    expect(surfaceSize("brick")).toBe(512);
    expect(Buffer.from(bakeSurface("brick").normal).equals(Buffer.from(architecturePixels("brick", 512).normal))).toBe(true);
  });
  it("bakes weapon surfaces with gloss in the normal map's alpha", () => {
    const set = bakeSurface(weaponBake("brass", 64));
    const page = weaponSurfaceMaps("brass", 64);
    expect(Buffer.from(set.diffuse).equals(Buffer.from(page.diffuse))).toBe(true);
    expect(Buffer.from(set.normal).equals(Buffer.from(page.normal))).toBe(true);
    expect(set.normal.length).toBe(64 * 64 * 4);
    expect(new Set(set.normal.filter((_, i) => i % 4 === 3)).size).toBeGreaterThan(8);
    expect(weaponSurfaceSizes("high").walnut).toBe(1024);
    expect(weaponSurfaceSizes("low").walnut).toBeLessThan(1024);
  });
  it("leaves the fort's stone to Fort Vaux", () => {
    expect(battlefieldSurfaces(false)).not.toContain("fort-stone");
    expect(battlefieldSurfaces(true)).toContain("fort-concrete");
    expect(battlefieldSurfaces(true)).not.toContain("mud");
  });
  it("without a worker, bakes on the page when the build ends", () => {
    const baker = new SurfaceBaker(undefined, 0);
    const texture = blank();
    expect(baker.live).toBe(false);
    baker.fill(texture, "wood", "gloss");
    expect(texture.uploads).toBe(0);
    finish(baker.settle(() => set(7)));
    expect(texture._levels[0]).toEqual(set(7).gloss);
    expect(texture.uploads).toBe(1);
  });
  it("fills textures as the workers' pixels come, before or after they are asked for", () => {
    const { ports, start } = workers();
    const baker = new SurfaceBaker(start, 2);
    const early = blank(),
      late = blank();
    baker.want(["wood", "plaster", "brick"]);
    baker.fill(early, "wood", "diffuse");
    // Two workers, three jobs: the third waits for the first to come free.
    expect(ports.map((p) => p.sent.length)).toEqual([1, 1]);
    ports[0].answer(set(1));
    expect(ports[0].sent.at(-1)).toEqual({ type: "bake", kind: "brick" });
    expect(early._levels[0]).toEqual(set(1).diffuse);
    baker.fill(late, "wood", "normal");
    expect(late._levels[0]).toEqual(set(1).normal);
    // Nothing is baked twice.
    expect(ports.flatMap((p) => p.sent)).toHaveLength(3);
  });
  it("takes on more workers once the player waits, and none when nothing is left to do", () => {
    const { ports, start } = workers();
    const baker = new SurfaceBaker(start, 1);
    baker.want(["wood", "plaster", "brick"]);
    expect(ports).toHaveLength(1);
    baker.hasten(3);
    expect(ports.map((p) => p.sent.length)).toEqual([1, 1, 1]);
    baker.hasten(4);
    expect(ports).toHaveLength(3);
  });
  it("begins in plain colours where it may, and draws them one at a time once the battle is on", async () => {
    vi.useFakeTimers();
    const { ports, start } = workers();
    const baker = new SurfaceBaker(start, 1),
      wood = { ...blank(), width: 2, height: 1 },
      steel = { ...blank(), width: 1, height: 1 },
      leaves = blank(),
      kept = blank();
    const one = new Uint8Array([1, 2, 3, 255]);
    baker.plain = (kind) => (kind === "foliage" ? undefined : { diffuse: one, normal: one, gloss: one });
    baker.fill(wood, "wood", "diffuse");
    baker.fill(steel, weaponBake("steel", 64), "diffuse");
    baker.fill(kept, "brick", "diffuse");
    baker.fill(leaves, "foliage", "diffuse");
    expect(ports[0].sent[0]).toEqual({ type: "bake", kind: "wood", kept: true });
    ports[0].answer(undefined);
    ports[0].answer(undefined);
    // Drawn on an earlier visit: sharp from the start.
    ports[0].answer(set(5));
    expect(kept._levels[0]).toEqual(set(5).diffuse);
    expect(wood._levels[0]).toEqual(new Uint8Array([...one, ...one]));
    // The leaves are worth the wait, and all it waits for.
    let settled = false;
    const settling = runSliced(baker.settle()).then(() => (settled = true));
    await vi.advanceTimersByTimeAsync(100);
    expect(settled).toBe(false);
    ports[0].answer(set(6));
    await vi.advanceTimersByTimeAsync(100);
    await settling;
    expect(baker.blunt).toBe(true);
    const sent = ports[0].sent.length,
      sharpening = baker.sharpen();
    expect(ports[0].sent.slice(sent)).toEqual([{ type: "bake", kind: "weapon-steel-64" }]);
    await vi.advanceTimersByTimeAsync(300);
    ports[0].answer(set(7));
    await vi.advanceTimersByTimeAsync(200);
    expect(steel._levels[0]).toEqual(set(7).diffuse);
    // It rests as long as that took.
    expect(ports[0].sent).toHaveLength(sent + 1);
    await vi.advanceTimersByTimeAsync(200);
    expect(ports[0].sent.at(-1)).toEqual({ type: "bake", kind: "wood" });
    ports[0].answer(set(8));
    await vi.advanceTimersByTimeAsync(500);
    await sharpening;
    expect(wood._levels[0]).toEqual(set(8).diffuse);
    expect(ports[0].sent.at(-1)).toEqual({ type: "keep" });
    vi.useRealTimers();
  });
  it("keeps a wall's bumps and shine at half the size for a phone, once", () => {
    const { ports, start } = workers();
    const baker = new SurfaceBaker(start, 1),
      made = () => {
        const texture = {
          ...blank(),
          width: 4,
          height: 2,
          resize: (w: number, h: number) => Object.assign(texture, { width: w, height: h }),
        };
        return texture;
      },
      [colour, bumps, steel] = [made(), made(), made()];
    baker.lean = true;
    baker.fill(colour, "brick", "diffuse");
    baker.fill(bumps, "brick", "normal");
    baker.fill(steel, weaponBake("steel", 64), "normal");
    baker.fill(bumps, "brick", "normal");
    expect([colour.width, bumps.width, steel.width]).toEqual([4, 2, 4]);
    expect(ports[0].sent[0]).toEqual({ type: "bake", kind: "brick", coarse: true });
    // Four pixels to one, twice as wide as high.
    const wide = new Uint8Array(4 * 2 * 4).map((_, i) => (i % 4) * 10 + (i >> 2) * 2);
    expect([...halved(wide)]).toEqual([5, 15, 25, 35, 9, 19, 29, 39]);
    const whole = { diffuse: wide, normal: wide, gloss: wide };
    expect(coarse("brick", whole)).toMatchObject({ diffuse: wide, normal: halved(wide) });
    expect(coarse(weaponBake("steel", 64), whole)).toBe(whole);
  });
  it("keeps one worker for that, and sends the others home at once", async () => {
    const { ports, start } = workers();
    const baker = new SurfaceBaker(start, 3),
      one = new Uint8Array([1, 2, 3, 255]);
    baker.plain = () => ({ diffuse: one, normal: one, gloss: one });
    for (const kind of ["wood", "brick", "slate"] as const) baker.fill(blank(), kind, "diffuse");
    for (const port of ports) port.answer(undefined);
    void baker.sharpen();
    expect(ports.map(({ sent }) => sent.at(-1)!.type)).toEqual(["bake", "keep", "keep"]);
    // Nothing that happens to one on its way home stops the one at work.
    ports[1].fail();
    expect(baker.live).toBe(true);
    baker.dispose();
  });
  it("draws a picture again that was let go and is wanted once more", async () => {
    const { ports, start } = workers();
    const baker = new SurfaceBaker(start, 1),
      one = new Uint8Array([1, 2, 3, 255]),
      late = blank();
    baker.plain = (kind) => (kind === "wood" ? { diffuse: one, normal: one, gloss: one } : undefined);
    baker.fill(blank(), "wood", "diffuse");
    baker.fill(blank(), "brick", "diffuse");
    ports[0].answer(undefined);
    ports[0].answer(set(1));
    const sharpening = baker.sharpen();
    baker.forget("brick");
    // Still to be drawn: not asked for twice.
    baker.forget("wood");
    baker.fill(late, "brick", "normal");
    ports[0].answer(set(2));
    await vi.waitFor(() => expect(ports[0].sent.at(-1)).toEqual({ type: "bake", kind: "brick" }));
    expect(baker.live).toBe(true);
    ports[0].answer(set(3));
    await sharpening;
    expect(late._levels[0]).toEqual(set(3).normal);
    expect(ports[0].sent.at(-1)).toEqual({ type: "keep" });
  });
  it("draws them two at a time, without a rest, where the machine has room", async () => {
    const { ports, start } = workers();
    const baker = new SurfaceBaker(start, 2),
      one = new Uint8Array([1, 2, 3, 255]);
    baker.plain = () => ({ diffuse: one, normal: one, gloss: one });
    baker.brisk = true;
    for (const kind of ["wood", "brick", "slate"] as const) baker.fill(blank(), kind, "diffuse");
    for (const port of [ports[0], ports[1], ports[0]]) port.answer(undefined);
    const sharpening = baker.sharpen(),
      drawn = () => ports.map(({ sent }) => sent.filter((job) => job.type === "bake" && !job.kept).length);
    expect(drawn()).toEqual([1, 1]);
    ports[0].answer(set(1));
    await new Promise((done) => setTimeout(done));
    expect(drawn()).toEqual([2, 1]);
    ports[1].answer(set(2));
    ports[0].answer(set(3));
    await sharpening;
    expect(baker.blunt).toBe(false);
  });
  it("sends no picture while the graphics driver is busy, and all of them once it is free", async () => {
    const { ports, start } = workers();
    const baker = new SurfaceBaker(start, 1),
      texture = blank();
    let busy = true;
    baker.driverBusy = () => busy;
    baker.fill(texture, "wood", "diffuse");
    const settled = runSliced(baker.settle());
    ports[0].answer(set(1));
    expect(texture._levels[0]).toEqual(set(1).diffuse);
    await new Promise((done) => setTimeout(done, 40));
    expect(texture.uploads).toBe(0);
    busy = false;
    await settled;
    expect(texture.uploads).toBe(1);
  });
  it("bakes on the page what a worker that gave out never sent", async () => {
    const { ports, start } = workers();
    const baker = new SurfaceBaker(start, 1);
    const texture = blank();
    baker.fill(texture, "bark", "diffuse");
    const settled = runSliced(baker.settle(() => set(3)));
    ports[0].fail();
    await settled;
    expect(texture._levels[0]).toEqual(set(3).diffuse);
  });
  it("bakes on the page what a worker that fell silent never sent", async () => {
    vi.useFakeTimers();
    try {
      const { ports, start } = workers();
      const baker = new SurfaceBaker(start, 1),
        [first, second] = [blank(), blank()];
      baker.fill(first, "bark", "diffuse");
      baker.fill(second, "wood", "diffuse");
      const settled = runSliced(baker.settle(() => set(3)));
      // Slow, but it answers: the wait begins anew.
      vi.advanceTimersByTime(longestSilence - 1000);
      ports[0].answer(set(1));
      vi.advanceTimersByTime(longestSilence - 1000);
      expect(baker.live).toBe(true);
      vi.advanceTimersByTime(1000);
      await settled;
      expect([first, second].map((t) => t._levels[0])).toEqual([set(1).diffuse, set(3).diffuse]);
    } finally {
      vi.useRealTimers();
    }
  });
  it("hands out ground in the order asked for, and names what never came", async () => {
    const { ports, start } = workers();
    const baker = new SurfaceBaker(start, 1),
      map = await battlefield("railhead");
    expect(baker.survey(map)).toBe(true);
    const keys = Array.from({ length: 25 }, (_, i) => `${i},0`);
    baker.shape(keys, () => undefined);
    // The battlefield goes ahead of the first job about its ground.
    expect(ports[0].sent.map((m) => m.type)).toEqual(["ground", "patches"]);
    const taken: unknown[] = [];
    const work = runSliced(baker.shaped((patch) => taken.push(typeof patch === "string" ? patch : patch.key)));
    ports[0].answer(
      keys
        .slice(0, 24)
        .reverse()
        .map((key) => ({ key }) as GroundPatch),
    );
    ports[0].fail();
    await work;
    expect(taken).toEqual(keys);
  });
  it("paints the ground from the map it hands over as from the whole one", async () => {
    for (const id of coopMapIds) {
      const map = await battlefield(id);
      if (!map.terrain) continue;
      const sent = structuredClone(paintedMap(map)) as MapDefinition;
      const page = groundSurfacePixels(map, 64),
        worker = groundSurfacePixels(sent, 64);
      expect(Buffer.from(worker.diffuse).equals(Buffer.from(page.diffuse)), id).toBe(true);
      expect(Buffer.from(worker.normal).equals(Buffer.from(page.normal)), id).toBe(true);
    }
  }, 60_000);
});

const set = (value: number): SurfaceSet => ({
  diffuse: new Uint8Array([value]),
  normal: new Uint8Array([value + 1]),
  gloss: new Uint8Array([value + 2]),
});
const blank = () => ({
  _levels: [] as unknown[],
  uploads: 0,
  upload() {
    this.uploads++;
  },
});
/** Workers that answer when told to. */
function workers() {
  const ports: { sent: BakeRequest[]; answer(a: BakeAnswer): void; fail(): void }[] = [];
  const start = () => {
    const sent: BakeRequest[] = [];
    const port = {
      onmessage: null as Worker["onmessage"],
      onerror: null as Worker["onerror"],
      terminate() {},
      postMessage: (message: BakeRequest) => void sent.push(message),
    };
    ports.push({
      sent,
      answer: (data) => port.onmessage?.call(undefined as never, { data } as MessageEvent),
      fail: () => port.onerror?.call(undefined as never, {} as ErrorEvent),
    });
    return port;
  };
  return { ports, start };
}
const battlefield = async (id: CoopMapId) => (await loadCoopBattle(id, "map")).map;
