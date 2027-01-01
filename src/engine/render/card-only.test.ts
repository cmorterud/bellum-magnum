import * as pc from "playcanvas";
import { expect, it, vi } from "vitest";
import { leaveOnCard, sendPart } from "./card-only";
import { onCard, withCard } from "./card.fixture";
import { destroyBuffer, onCardOnly } from "./give-back";

function corners(...numbers: number[]) {
  const device = withCard(new pc.NullGraphicsDevice()),
    format = new pc.VertexFormat(device, [{ semantic: pc.SEMANTIC_POSITION, components: 3, type: pc.TYPE_FLOAT32 }]),
    buffer = new pc.VertexBuffer(device, format, numbers.length / 3, { data: new Float32Array(numbers).buffer });
  return { device, buffer, card: () => [...new Float32Array(onCard(buffer))] };
}

it("gives the page's copy back and makes another when asked", () => {
  const { buffer, card } = corners(1, 2, 3, 4, 5, 6),
    copy = buffer.lock() as ArrayBuffer,
    write = vi.fn((memory: ArrayBuffer) => new Float32Array(memory).set([1, 2, 3, 4, 5, 6]));
  leaveOnCard(buffer, write);
  expect(copy.byteLength).toBe(0);
  expect(write).not.toHaveBeenCalled();
  expect([...new Float32Array(buffer.lock() as ArrayBuffer)]).toEqual(card());
});

it("sends a part with a copy on the page or without", () => {
  const { buffer, card } = corners(1, 2, 3, 4, 5, 6);
  sendPart(buffer, 12, new Float32Array([7, 8, 9]));
  expect(card()).toEqual([1, 2, 3, 7, 8, 9]);
  expect([...new Float32Array(buffer.lock() as ArrayBuffer)]).toEqual(card());
  leaveOnCard(buffer, () => {});
  sendPart(buffer, 4, new Float32Array([0, 0]));
  expect(card()).toEqual([1, 0, 0, 7, 8, 9]);
});

it("is destroyed without making a copy, and its size is counted off", () => {
  const { device, buffer } = corners(1, 2, 3),
    write = vi.fn(),
    vram = (device as unknown as { _vram: { vb: number } })._vram,
    before = vram.vb;
  leaveOnCard(buffer, write);
  expect(onCardOnly(buffer)).toBe(true);
  destroyBuffer(buffer);
  expect(write).not.toHaveBeenCalled();
  expect(vram.vb).toBe(before - 12);
});
