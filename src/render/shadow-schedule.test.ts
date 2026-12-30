import * as pc from "playcanvas";
import { expect, it } from "vitest";
import type { Renderer } from "../rendering";
import { leaveOutShadows } from "./shadow-schedule";

it("leaves the sun's shadows out while the computer is too slow, and brings them back", () => {
  const light = { numCascades: 1, shadowIntensity: 0.6, shadowUpdateOverrides: null } as unknown as pc.LightComponent,
    slow = { shadeless: false },
    self = { dynamicResolution: slow, cascadeViews: [{}], look: { sun: { shadowStrength: 0.7 } } } as unknown as Renderer;
  expect(leaveOutShadows(self, light)).toBe(false);
  // The match's own light stays as it is.
  expect(light.shadowIntensity).toBe(0.6);
  slow.shadeless = true;
  expect(leaveOutShadows(self, light)).toBe(true);
  expect([light.shadowIntensity, light.shadowUpdateOverrides]).toEqual([0, [pc.SHADOWUPDATE_NONE]]);
  expect(self.cascadeViews).toEqual([]);
  slow.shadeless = false;
  expect(leaveOutShadows(self, light)).toBe(false);
  expect(light.shadowIntensity).toBe(0.7);
});
