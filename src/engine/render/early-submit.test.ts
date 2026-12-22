import { describe, expect, it, vi } from "vitest";
import { installEarlySubmit } from "./early-submit";

function fake() {
  const order: string[] = [];
  const device = {
    gl: { flush: vi.fn(() => order.push("flush")) },
    _drawCallsPerFrame: 0,
    endRenderPass: (pass: unknown) => void order.push(`end ${pass}`),
  };
  installEarlySubmit(device as never, { draws: 100 });
  const pass = (name: string, draws: number) => {
    device._drawCallsPerFrame += draws;
    device.endRenderPass(name);
  };
  return { order, device, pass };
}

describe("early submit", () => {
  it("flushes after the passes that draw a lot, once they have ended", () => {
    const { order, pass } = fake();
    pass("shadows", 150);
    pass("scene", 400);
    pass("blur", 1);
    expect(order).toEqual(["end shadows", "flush", "end scene", "flush", "end blur"]);
  });

  it("adds up small passes, and starts again each frame", () => {
    const { device, pass } = fake();
    for (let i = 0; i < 4; i++) pass("cascade", 40);
    expect(device.gl.flush).toHaveBeenCalledTimes(1);
    device._drawCallsPerFrame = 0;
    pass("cascade", 40);
    expect(device.gl.flush).toHaveBeenCalledTimes(1);
    pass("scene", 100);
    expect(device.gl.flush).toHaveBeenCalledTimes(2);
  });

  it("leaves a device without WebGL alone", () => {
    const end = () => {},
      device = { endRenderPass: end, _drawCallsPerFrame: 0 };
    installEarlySubmit(device as never);
    expect(device.endRenderPass).toBe(end);
  });
});
