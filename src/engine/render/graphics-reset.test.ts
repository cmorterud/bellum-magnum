import { expect, it } from "vitest";
import { installGraphicsReset } from "./graphics-reset";

// As the engine keeps a buffer: a handle, made on the first upload.
class Device {
  card = 1;
  handle: number | null = null;
  upload() {
    this.handle ??= this.card;
  }
  loseContext() {
    this.handle = null;
  }
  restoreContext() {
    this.card++;
    this.upload();
  }
}

it("sends a buffer again that was filled while the graphics card was away", () => {
  const device = new Device();
  installGraphicsReset(device);
  device.upload();
  device.loseContext();
  device.upload();
  device.restoreContext();
  expect(device.handle).toBe(device.card);
});
