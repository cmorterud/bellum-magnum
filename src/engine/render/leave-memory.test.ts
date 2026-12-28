import * as pc from "playcanvas";
import { expect, it, vi } from "vitest";
import { giveBackOnLeaving } from "./leave-memory";

function held() {
  const handlers = new Map<string, () => void>(),
    loseContext = vi.fn(),
    corners = new ArrayBuffer(64),
    picture = new Uint8Array(32),
    face = new Uint8Array(16),
    image = { width: 4 },
    page = new EventTarget(),
    device = {
      buffers: new Set([{ lock: () => corners }, { lock: () => null }, {}]),
      textures: new Set([{ _levels: [picture, image, null] }, { _levels: [[face, null]] }, {}]),
      gl: { getExtension: () => ({ loseContext }) },
      on: (name: string, run: () => void) => void handlers.set(name, run),
    };
  giveBackOnLeaving(device as unknown as pc.GraphicsDevice, page);
  const leave = (persisted: boolean) => page.dispatchEvent(Object.assign(new Event("pagehide"), { persisted }));
  return { leave, destroy: () => handlers.get("destroy")!(), left: () => [corners, picture, face].map((m) => m.byteLength), loseContext };
}

it("empties buffers, textures and the graphics card when the page is left", () => {
  const { leave, left, loseContext } = held();
  leave(false);
  expect(left()).toEqual([0, 0, 0]);
  expect(loseContext).toHaveBeenCalledOnce();
});

it("leaves a page the Back button may bring back as it is", () => {
  const { leave, left, loseContext } = held();
  leave(true);
  expect(left()).toEqual([64, 32, 16]);
  expect(loseContext).not.toHaveBeenCalled();
});

it("forgets a device that was destroyed before", () => {
  const { leave, destroy, left } = held();
  destroy();
  leave(false);
  expect(left()).toEqual([64, 32, 16]);
});

it("finds what the engine's own device holds", () => {
  const device = new pc.NullGraphicsDevice({ width: 1, height: 1 } as unknown as HTMLCanvasElement);
  const page = new EventTarget(),
    mesh = pc.Mesh.fromGeometry(device, new pc.BoxGeometry()),
    copy = mesh.vertexBuffer.lock() as ArrayBuffer;
  giveBackOnLeaving(device, page);
  expect(copy.byteLength).toBeGreaterThan(0);
  page.dispatchEvent(new Event("pagehide"));
  expect(copy.byteLength).toBe(0);
});
