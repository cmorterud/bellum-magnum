import * as pc from "playcanvas";

// Things too small to see are not drawn: the breech lever of a gun across the
// field, or a part scaled away to nothing. Each such part cost a draw in the
// picture and one more in every shadow map it stood in, a tenth of all draws
// on Spring Offensive (2026-12-28).

type Seen = pc.MeshInstance & { _isVisible(camera: pc.Camera): boolean };
type View = pc.Camera & { position?: pc.Vec3; _node?: pc.GraphNode };

/** Pixels from the middle of a thing to its edge under which it is left out. Its whole width is twice this. */
export const smallest = 0.75;

const least = new WeakMap<object, number>();
/** Leaves this one out under so many pixels already: a thing that says nothing from afar, and costs a draw of its own. */
export function leaveOutUnder<T extends pc.MeshInstance>(instance: T, pixels: number): T {
  least.set(instance, pixels);
  return instance;
}

/** How many pixels of the camera's picture a ball this wide takes from its middle to its edge. */
export function pixelsAcross(camera: pc.Camera, x: number, y: number, z: number, radius: number, pictureHeight: number) {
  if (camera.projection === pc.PROJECTION_ORTHOGRAPHIC) return ((radius / camera.orthoHeight) * pictureHeight) / 2;
  const eye = (camera as View)._node!.getPosition(),
    dx = x - eye.x,
    dy = y - eye.y,
    dz = z - eye.z,
    away = Math.sqrt(dx * dx + dy * dy + dz * dz) - radius;
  if (away <= 0) return Number.POSITIVE_INFINITY;
  const half = Math.tan((camera.fov * Math.PI) / 360);
  // A field of view measured across is wider than one measured up and down.
  return ((radius / away / half) * pictureHeight * (camera.horizontalFov ? camera.aspectRatio : 1)) / 2;
}

let screenHeight = () => 0;

/**
 * The same for parts of a thing joined under its skin, whose bounds cost too much to ask for each time: `radius` is
 * theirs as they were joined, and the thing stands at `root`.
 */
export function leaveOutPartUnder(instance: pc.MeshInstance, root: pc.GraphNode, radius: number, pixels: number) {
  instance.isVisibleFunc = (camera: pc.Camera) => {
    const { x, y, z } = root.getPosition(),
      height = (camera.renderTarget?.height ?? screenHeight()) * camera.rect.w;
    if (height > 0 && pixelsAcross(camera, x, y, z, radius, height) < pixels) return false;
    return (camera.frustum as pc.Frustum & { containsAabb(b: pc.BoundingBox): boolean }).containsAabb(instance.aabb);
  };
}

/** `screen` is the height in pixels of a picture drawn straight to the page. */
export function installTooSmall(screen: () => number, proto = pc.MeshInstance.prototype as unknown as Seen) {
  const inView = proto._isVisible;
  screenHeight = screen;
  proto._isVisible = function (this: Seen, camera: pc.Camera) {
    if (!inView.call(this, camera)) return false;
    // A lamp or a spark still shows when it is smaller than a pixel. A batch answers for
    // its own parts, and the bounds of a skin are worked out anew each time they are asked for.
    if (this.isVisibleFunc || this.transparent || this.skinInstance) return true;
    const height = (camera.renderTarget?.height ?? screen()) * camera.rect.w;
    // Its bounds were worked out for the test above.
    const { center, halfExtents: h } = this.aabb,
      radius = Math.sqrt(h.x * h.x + h.y * h.y + h.z * h.z);
    return pixelsAcross(camera, center.x, center.y, center.z, radius, height) >= (least.get(this) ?? smallest);
  };
  return () => {
    proto._isVisible = inView;
    screenHeight = () => 0;
  };
}
