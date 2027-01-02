import type * as pc from "playcanvas";
import { expect, it, vi } from "vitest";
import { SurfaceBaker, type SurfaceSet } from "../surface-bake";
import { PictureCopies } from "./picture-copies";

const picture = (n: number) => new Uint8Array(16).fill(n);
const pictures: SurfaceSet = { diffuse: picture(1), normal: picture(2), gloss: picture(3) };
function texture(level: Uint8Array, waiting = false) {
  return { _levels: [level] as (Uint8Array | null)[], _needsUpload: waiting, device: {} as object | null, upload: vi.fn() };
}
function card() {
  const heard = new Map<string, () => void>();
  return {
    device: { on: (name: string, run: () => void) => void heard.set(name, run) } as unknown as pc.GraphicsDevice,
    say: (name: string) => heard.get(name)!(),
  };
}
const held = (t: ReturnType<typeof texture>, kind: "wood" | "ground-atlas") => ({
  texture: t as unknown as pc.Texture,
  kind,
  channel: "diffuse" as const,
});

it("lets go of a texture's picture once the card has it, but not of the ground's", () => {
  vi.useFakeTimers();
  const wood = texture(picture(1)),
    slow = texture(picture(2), true),
    shared = texture(slow._levels[0]!),
    gone = { ...texture(picture(4), true), device: null },
    ground = texture(picture(3)),
    was = wood._levels[0]!;
  const copies = (...filled: ReturnType<typeof held>[]) => ({ filled, live: false, lean: false, forget: vi.fn() }),
    baker = copies(held(wood, "wood"), held(slow, "wood"), held(shared, "wood"), held(gone, "wood"), held(ground, "ground-atlas"));
  new PictureCopies(card().device, baker);
  expect(wood._levels[0]).toBeNull();
  // Still to be sent, for one of the two.
  expect([slow._levels[0], shared._levels[0]]).toEqual([picture(2), picture(2)]);
  slow._needsUpload = false;
  vi.advanceTimersByTime(3000);
  expect([slow._levels[0], shared._levels[0]]).toEqual([null, null]);
  expect(was.byteLength).toBe(0);
  expect(baker.forget).toHaveBeenCalledWith("wood");
  expect(ground._levels[0]).toEqual(picture(3));
  vi.useRealTimers();
});

it("has them drawn again when the card comes back", async () => {
  const wood = texture(picture(9)),
    { device, say } = card(),
    // No workers: the page draws them.
    baker = new SurfaceBaker(undefined, 0),
    settle = baker.settle.bind(baker);
  baker.settle = () => settle(() => pictures);
  new PictureCopies(device, { filled: [held(wood, "wood")], live: false, lean: false, forget: vi.fn() }, () => baker);
  expect(wood._levels[0]).toBeNull();
  say("devicerestored");
  await vi.waitFor(() => expect(wood.upload).toHaveBeenCalled());
  await vi.waitFor(() => expect(wood._levels[0]).toBeNull());
});

it("looks again while some are still to be drawn", () => {
  vi.useFakeTimers();
  const wood = texture(picture(1)),
    baker = { filled: [held(wood, "wood")], live: true, lean: false, forget: vi.fn() };
  new PictureCopies(card().device, baker);
  wood._levels[0] = picture(5);
  vi.advanceTimersByTime(3000);
  expect(wood._levels[0]).toBeNull();
  baker.live = false;
  vi.advanceTimersByTime(3000);
  expect(vi.getTimerCount()).toBe(0);
  vi.useRealTimers();
});
