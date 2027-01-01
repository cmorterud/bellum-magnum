// On a computer still too slow at the coarsest picture
// (src/engine/render/dynamic-resolution.ts) the sun's shadows are neither drawn
// nor seen. The materials still look for them: other shaders would take seconds
// to make there. `?shadowless=1` shows it, `?shadowless=0` forbids it.
import * as pc from "playcanvas";
import { basicComputer } from "../basic-computer";
import { phoneVisit } from "../phone-visit";
import { cornerSphere, shadowCascadeCovers, shadowCascadeDue, shadowCascadeEvery, shadowCascadeReuse } from "./shared";
import { profileOf } from "../graphics-quality";
import type { Renderer } from "../rendering";
import { hasSwitch, onUnlessOff } from "../visual-switches";

export const shadowless = (self: Pick<Renderer, "dynamicResolution">) =>
  hasSwitch("shadowless") ? onUnlessOff("shadowless") : !!self.dynamicResolution?.shadeless;

const without = new WeakSet<pc.LightComponent>();
/** Before a picture is drawn; true while its shadows are left out. */
export function leaveOutShadows(self: Renderer, light: pc.LightComponent) {
  if (shadowless(self)) {
    without.add(light);
    light.shadowIntensity = 0;
    light.shadowUpdateOverrides = Array.from({ length: light.numCascades }, () => pc.SHADOWUPDATE_NONE);
    // Drawn anew once they are back.
    self.cascadeViews.length = 0;
    return true;
  }
  if (without.delete(light)) light.shadowIntensity = self.look.sun.shadowStrength;
  return false;
}

// Far cascades are fitted on a sphere `shadowCascadeReuse.margin` larger
// than their slice (the engine asks the camera for the slice's corners only
// to fit cascades), so they can be reused for a while as the view turns.
// `first`: the nearest one is reused too.
function widenFarCascades(camera: pc.Camera, first: boolean) {
  const tagged = camera as pc.Camera & { cascadeWidened?: boolean; reusesFirst?: boolean };
  tagged.reusesFirst = first;
  if (tagged.cascadeWidened) return;
  tagged.cascadeWidened = true;
  const corners = camera.getFrustumCorners.bind(camera);
  const centre = new pc.Vec3();
  camera.getFrustumCorners = (near = camera.nearClip, far = camera.farClip) => {
    const points = corners(near, far);
    if (near <= camera.nearClip && !tagged.reusesFirst) return points;
    centre.set(0, 0, 0);
    for (let i = 0; i < 8; i++) centre.add(points[i]);
    centre.mulScalar(1 / 8);
    const k = shadowCascadeReuse.margin;
    for (let i = 0; i < 8; i++) {
      const p = points[i];
      p.set(centre.x + (p.x - centre.x) * k, centre.y + (p.y - centre.y) * k, centre.z + (p.z - centre.z) * k);
    }
    return points;
  };
}

const sliceCorners = Array.from({ length: 8 }, () => new pc.Vec3());
export function scheduleShadowCascades(self: Renderer) {
  const light = self.sun?.light;
  const camera = self.camera?.camera?.camera;
  if (light?.castShadows && leaveOutShadows(self, light)) return;
  // One cascade alone is drawn every frame, but on a basic computer.
  const alone = light?.numCascades === 1 ? profileOf(self.quality, self.eased, basicComputer.on, phoneVisit.on).shadowEvery : undefined;
  if (!light?.castShadows || (light.numCascades < 2 && !alone) || !self.camera || !camera) {
    if (light?.shadowUpdateOverrides) light.shadowUpdateOverrides = null;
    self.cascadeViews.length = 0;
    return;
  }
  widenFarCascades(camera, !!alone);
  const overrides = (light.shadowUpdateOverrides ??= []);
  const engineLight = (light as unknown as { _light?: { _shadowCascadeDistances?: number[] } })._light;
  const distances = engineLight?._shadowCascadeDistances;
  const world = self.camera.getWorldTransform();
  // Paused frames and hitches say nothing about the rate.
  if (self.frameDt > 0 && self.frameDt < 0.1) self.smoothFrameDt += (self.frameDt - self.smoothFrameDt) * 0.05;
  const every = shadowCascadeEvery(self.smoothFrameDt);
  for (let cascade = 0; cascade < light.numCascades; cascade++) {
    let due = alone
      ? !distances || self.drawCount % alone === 0
      : cascade === 0 || !distances || shadowCascadeDue(cascade, self.drawCount, every);
    let sphere: ReturnType<typeof cornerSphere> | undefined;
    if ((cascade > 0 || alone) && distances) {
      // The slice as the engine will fit it this frame, unwidened.
      const near = cascade ? distances[cascade - 1] : camera.nearClip,
        far = distances[cascade];
      const points = (pc.Camera.prototype.getFrustumCorners as (n: number, f: number) => pc.Vec3[]).call(camera, near, far);
      for (let i = 0; i < 8; i++) world.transformPoint(points[i], sliceCorners[i]);
      sphere = cornerSphere(sliceCorners);
      if (!shadowCascadeCovers(self.cascadeViews[cascade], sphere, light.shadowResolution)) due = true;
    }
    overrides[cascade] = due ? pc.SHADOWUPDATE_THISFRAME : pc.SHADOWUPDATE_NONE;
    if (due) self.cascadeViews[cascade] = sphere && { ...sphere, radius: sphere.radius * shadowCascadeReuse.margin };
  }
}
