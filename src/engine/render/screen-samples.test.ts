import { describe, expect, it } from "vitest";
import { setScreenSamples } from "./screen-samples";

const device = (samples: number, maxSamples = 4) => ({ samples, maxSamples, _defaultFramebufferChanged: false });

describe("the canvas's samples", () => {
  it("has the engine make the canvas target again only when they change", () => {
    const d = device(4);
    setScreenSamples(d, 4);
    expect(d).toEqual({ samples: 4, maxSamples: 4, _defaultFramebufferChanged: false });
    setScreenSamples(d, 1);
    expect(d).toEqual({ samples: 1, maxSamples: 4, _defaultFramebufferChanged: true });
  });

  it("never asks for more than the device has", () => {
    const d = device(1, 1);
    setScreenSamples(d, 4);
    expect(d).toEqual({ samples: 1, maxSamples: 1, _defaultFramebufferChanged: false });
  });
});
