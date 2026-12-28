import { describe, expect, it } from "vitest";
import { drawnWith, passTimes } from "./frame-profile";

describe("timing each render pass", () => {
  const mac = "ANGLE (Apple, ANGLE Metal Renderer: Apple M3, Unspecified Version)",
    windows = "ANGLE (NVIDIA, NVIDIA Tesla T4 Direct3D11 vs_5_0 ps_5_0, D3D11)";
  it("is left out where the queries themselves slow the game", () => {
    expect(passTimes(mac, "")).toBe(false);
    expect(passTimes(windows, "")).toBe(true);
    expect(passTimes(undefined, "")).toBe(true);
  });
  it("can be asked for either way", () => {
    expect(passTimes(mac, "?profile&passtimes=1")).toBe(true);
    expect(passTimes(windows, "?passtimes=0")).toBe(false);
  });
});

it("says what a new shader was made for", () => {
  const shader = {},
    scene = { name: "Untitled", parent: null },
    mesh = (name: string, made: object) => ({
      node: { name, parent: { name: "tank", parent: scene } },
      material: { name: "steel" },
      _shaderCache: new Map([[1, { shader: made }]]),
    }),
    layer = { meshInstances: [mesh("hull", {})], shadowCasters: [mesh("wreck", shader)] },
    app = { scene: { layers: { layerList: [layer] } } } as unknown as Parameters<typeof drawnWith>[0];
  expect(drawnWith(app, shader)).toBe("tank / wreck (steel)");
  expect(drawnWith(app, {})).toBeUndefined();
});
