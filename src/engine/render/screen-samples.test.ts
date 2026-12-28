import { describe, expect, it, vi } from "vitest";
import { setScreenSamples } from "./screen-samples";

const device = (samples: number, maxSamples = 4) => ({ samples, maxSamples, backBufferSize: { set: vi.fn() } });

describe("the canvas's samples", () => {
  it("has the engine make the canvas target again only when they change", () => {
    const d = device(4);
    setScreenSamples(d, 4);
    expect(d.samples).toBe(4);
    expect(d.backBufferSize.set).not.toHaveBeenCalled();
    setScreenSamples(d, 1);
    expect(d.samples).toBe(1);
    expect(d.backBufferSize.set).toHaveBeenCalledWith(0, 0);
  });

  it("never asks for more than the device has", () => {
    const d = device(1, 1);
    setScreenSamples(d, 4);
    expect(d.samples).toBe(1);
    expect(d.backBufferSize.set).not.toHaveBeenCalled();
  });
});
