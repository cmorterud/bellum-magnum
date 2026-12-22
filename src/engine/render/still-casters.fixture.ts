import * as pc from "playcanvas";

// For tests: a device that keeps what a draw in several stretches is given, as
// the WebGL one does, and what a still caster then draws for a camera.

type Commands = { count: number; impl: { glCounts: Int32Array; glOffsetsBytes: Int32Array } };

export function multiDrawDevice() {
  const device = new pc.NullGraphicsDevice();
  Object.assign(device, {
    createDrawCommandImpl: () => ({
      allocate(n: number) {
        Object.assign(this, { glCounts: new Int32Array(n), glOffsetsBytes: new Int32Array(n) });
      },
      add(this: Commands["impl"], i: number, n: number, _: number, from: number) {
        this.glCounts[i] = n;
        this.glOffsetsBytes[i] = from;
      },
    }),
  });
  return device;
}

// Looks at boxes whose centre is within `reach` metres of x = 0.
export const cameraOver = (reach: number) =>
  ({ id: reach, frustum: { containsAabb: (b: pc.BoundingBox) => Math.abs(b.center.x) <= reach } }) as unknown as pc.Camera;

export const stillCasters = (layer: pc.Layer) =>
  (layer as unknown as { shadowCasters: pc.MeshInstance[] }).shadowCasters.filter((m) => m.node?.name === "still shadows");

// The stretches of triangle corners one caster draws for the camera: from, count.
export function stretchesOf(caster: pc.MeshInstance, camera: pc.Camera) {
  if (!caster.isVisibleFunc!(camera)) return [];
  const commands = (caster as unknown as { drawCommands: Map<unknown, Commands> }).drawCommands.get(camera.id)!,
    { glCounts, glOffsetsBytes } = commands.impl;
  return Array.from({ length: commands.count }, (_, i) => [glOffsetsBytes[i], glCounts[i]]);
}
// The same, with the corners themselves.
export function drawnBy(caster: pc.MeshInstance, camera: pc.Camera) {
  const stretches = stretchesOf(caster, camera),
    at = new Float32Array(caster.mesh!.vertexBuffer.lock() as ArrayBuffer),
    indices = new Uint32Array(caster.mesh!.indexBuffer[0].lock() as ArrayBuffer),
    corners = stretches.flatMap(([from, count]) =>
      Array.from(indices.subarray(from, from + count), (v) => [...at.subarray(v * 3, v * 3 + 3)]),
    );
  return { stretches: stretches.length, corners };
}
